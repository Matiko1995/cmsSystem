create function platform.product_changed() returns trigger language plpgsql security definer set search_path = pg_catalog, platform as $$
declare target uuid;
begin
  select id into strict target from platform.tenants where schema_name = tg_table_schema;
  execute format('insert into %I.product_outbox(product_id, revision) values($1,$2)', tg_table_schema) using new.id, new.revision;
  if new.status <> 'published' or new.deleted_at is not null then
    update platform.catalog_products set status = 'withdrawn', data = '{}', reason = 'source unpublished', updated_at = now() where tenant_id = target and source_product_id = new.id;
    insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, reason) values(target, new.id, coalesce(platform.user_id()::text, 'database'), 'withdraw', 'success', 'source unpublished');
  end if;
  return new;
end $$;

create function platform.provision_tenant(target uuid, tenant_name text, tenant_theme text) returns text language plpgsql security definer set search_path = pg_catalog, platform as $$
declare namespace text := 'tenant_' || replace(target::text, '-', ''); relation text;
begin
  if namespace !~ '^tenant_[a-f0-9]{32}$' then raise exception 'Invalid schema'; end if;
  insert into platform.tenants(id, schema_name, name, theme) values(target, namespace, tenant_name, tenant_theme);
  execute format('create schema %I', namespace);
  execute format('revoke all on schema %I from public', namespace);
  execute format('grant usage on schema %I to cms_web', namespace);
  execute format('create table %I.site_settings (id integer primary key check(id = 1), data jsonb not null, home jsonb not null, updated_at timestamptz not null default now())', namespace);
  execute format('create table %I.categories (id uuid primary key default gen_random_uuid(), parent_id uuid references %I.categories(id) on delete restrict, slug text unique not null, sort integer not null default 0, data jsonb not null, check(parent_id is distinct from id))', namespace, namespace);
  foreach relation in array array['products','articles','pages'] loop
    execute format('create table %I.%I (id uuid primary key default gen_random_uuid(), slug text unique not null, status text not null check(status in (''draft'',''published'')), category_id uuid references %I.categories(id) on delete restrict, data jsonb not null, revision bigint not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz)', namespace, relation, namespace);
    execute format('alter table %I.%I enable row level security', namespace, relation);
    execute format('alter table %I.%I force row level security', namespace, relation);
    execute format('create policy public_read on %I.%I for select to cms_web using(platform.is_tenant(%L::uuid) and status = ''published'' and deleted_at is null)', namespace, relation, target);
    execute format('create policy member_all on %I.%I for all to cms_web using(platform.is_member(%L::uuid)) with check(platform.is_member(%L::uuid))', namespace, relation, target, target);
    execute format('grant select, insert, update on %I.%I to cms_web', namespace, relation);
    execute format('create index on %I.%I(updated_at, id)', namespace, relation);
  end loop;
  execute format('create table %I.media_assets (id uuid primary key default gen_random_uuid(), blob_key text unique not null, filename text not null, mime_type text not null, size integer not null check(size > 0), visibility text not null check(visibility in (''public'',''private'')), created_at timestamptz not null default now())', namespace);
  execute format('create table %I.inquiries (id uuid primary key default gen_random_uuid(), data jsonb not null, created_at timestamptz not null default now())', namespace);
  execute format('create table %I.product_outbox (id bigint generated always as identity primary key, event_id uuid unique not null default gen_random_uuid(), product_id uuid not null, revision bigint not null, dispatched_at timestamptz, created_at timestamptz not null default now())', namespace);
  foreach relation in array array['site_settings','categories','media_assets','inquiries','product_outbox'] loop
    execute format('alter table %I.%I enable row level security', namespace, relation);
    execute format('alter table %I.%I force row level security', namespace, relation);
    if relation <> 'product_outbox' then
      execute format('create policy member_all on %I.%I for all to cms_web using(platform.is_member(%L::uuid)) with check(platform.is_member(%L::uuid))', namespace, relation, target, target);
      execute format('grant select, insert, update, delete on %I.%I to cms_web', namespace, relation);
    end if;
  end loop;
  foreach relation in array array['site_settings','categories'] loop
    execute format('create policy public_read on %I.%I for select to cms_web using(platform.is_tenant(%L::uuid))', namespace, relation, target);
  end loop;
  execute format('create policy public_read on %I.media_assets for select to cms_web using(platform.is_tenant(%L::uuid) and visibility = ''public'')', namespace, target);
  execute format('create policy public_inquiry on %I.inquiries for insert to cms_web with check(platform.is_tenant(%L::uuid))', namespace, target);
  execute format('create policy member_read on %I.product_outbox for select to cms_web using(platform.is_member(%L::uuid))', namespace, target);
  execute format('grant select on %I.product_outbox to cms_web', namespace);
  execute format('create trigger product_changed after insert or update on %I.products for each row execute function platform.product_changed()', namespace);
  return namespace;
end $$;
revoke execute on function platform.provision_tenant(uuid,text,text), platform.product_changed() from public;
