create schema if not exists platform;
revoke all on schema platform from public;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'cms_web') then create role cms_web nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'cms_sync') then create role cms_sync nologin noinherit; end if;
end $$;

create table platform.tenants (
  id uuid primary key default gen_random_uuid(),
  schema_name text unique not null check (schema_name ~ '^tenant_[a-f0-9]{32}$'),
  name text not null,
  theme text not null default 'zhongchen',
  active boolean not null default true,
  schema_version integer not null default 1,
  next_scan_at timestamptz not null default now(),
  scan_cursor uuid,
  created_at timestamptz not null default now()
);
create table platform.tenant_domains (
  hostname text primary key check (hostname = lower(hostname) and hostname !~ '[/@\s]'),
  tenant_id uuid not null references platform.tenants(id),
  verified_at timestamptz,
  verification_token text not null,
  created_at timestamptz not null default now()
);
create table platform.tenant_memberships (
  tenant_id uuid not null references platform.tenants(id),
  user_id uuid not null,
  active boolean not null default true,
  primary key (tenant_id, user_id)
);
create table platform.platform_admins (user_id uuid primary key);
create table platform.consent_agreements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(id),
  version integer not null,
  signed_by text not null,
  evidence_reference text not null,
  evidence_sha256 text not null check (evidence_sha256 ~ '^[a-f0-9]{64}$'),
  signed_at timestamptz not null,
  valid_until timestamptz not null,
  allowed_fields text[] not null,
  product_ids uuid[],
  revoked_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, version),
  check (valid_until > signed_at),
  check (allowed_fields <@ array['title','summary','body','specifications','variants','cover','seo','categoryId','slug']::text[])
);
create unique index one_live_consent on platform.consent_agreements(tenant_id) where revoked_at is null;
create table platform.category_mappings (
  tenant_id uuid not null references platform.tenants(id),
  source_category_id uuid not null,
  target_category text not null,
  primary key (tenant_id, source_category_id)
);
create table platform.moderation_rules (term text primary key, active boolean not null default true);
create table platform.catalog_products (
  tenant_id uuid not null references platform.tenants(id),
  source_product_id uuid not null,
  source_revision bigint not null,
  consent_id uuid references platform.consent_agreements(id),
  consent_version integer,
  data jsonb not null default '{}',
  category text,
  fingerprint text,
  status text not null check (status in ('published','review','withdrawn')),
  reason text,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, source_product_id)
);
create table platform.event_inbox (
  tenant_id uuid not null references platform.tenants(id),
  event_id uuid not null,
  product_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, event_id)
);
create table platform.sync_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenants(id),
  product_id uuid not null,
  status text not null default 'pending' check(status in ('pending','running','done','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease_until timestamptz,
  lease_token uuid,
  last_error text,
  created_at timestamptz not null default now()
);
create index sync_jobs_ready on platform.sync_jobs(status, available_at);
create unique index sync_jobs_pending_product on platform.sync_jobs(tenant_id, product_id) where status = 'pending';
create table platform.audit_log (
  id bigint generated always as identity primary key,
  tenant_id uuid references platform.tenants(id),
  product_id uuid,
  actor text not null,
  operation text not null,
  outcome text not null,
  reason text,
  event_id uuid,
  job_id uuid,
  consent_id uuid,
  created_at timestamptz not null default now()
);
create table platform.rate_limits (key text primary key, window_start timestamptz not null, count integer not null);

create function platform.user_id() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function platform.is_platform_admin() returns boolean language sql stable security definer set search_path = pg_catalog, platform as $$
  select exists(select 1 from platform.platform_admins where user_id = platform.user_id())
$$;
create function platform.is_tenant(target uuid) returns boolean language sql stable security definer set search_path = pg_catalog, platform as $$
  select target = nullif(current_setting('app.tenant_id', true), '')::uuid and exists(select 1 from platform.tenants where id = target and active)
$$;
create function platform.is_member(target uuid) returns boolean language sql stable security definer set search_path = pg_catalog, platform as $$
  select platform.is_tenant(target) and exists(select 1 from platform.tenant_memberships where tenant_id = target and user_id = platform.user_id() and active)
$$;
create function platform.resolve_domain(request_host text) returns table(id uuid, schema_name text, name text, theme text) language sql stable security definer set search_path = pg_catalog, platform as $$
  select tenant.id, tenant.schema_name, tenant.name, tenant.theme from platform.tenants tenant join platform.tenant_domains domain on domain.tenant_id = tenant.id where domain.hostname = lower(request_host) and domain.verified_at is not null and tenant.active
$$;
create function platform.consume_rate_limit(bucket text, max_count integer, seconds integer) returns boolean language plpgsql security definer set search_path = pg_catalog, platform as $$
declare used integer;
begin
  insert into platform.rate_limits(key, window_start, count) values (bucket, now(), 1)
  on conflict(key) do update set count = case when platform.rate_limits.window_start < now() - make_interval(secs => seconds) then 1 else platform.rate_limits.count + 1 end,
    window_start = case when platform.rate_limits.window_start < now() - make_interval(secs => seconds) then now() else platform.rate_limits.window_start end returning count into used;
  return used <= max_count;
end $$;

do $$ declare relation text; begin
  foreach relation in array array['tenants','tenant_domains','tenant_memberships','platform_admins','consent_agreements','category_mappings','moderation_rules','catalog_products','event_inbox','sync_jobs','audit_log'] loop
    execute format('alter table platform.%I enable row level security', relation);
    execute format('create policy platform_read on platform.%I for select to cms_web using (platform.is_platform_admin())', relation);
    execute format('grant select on platform.%I to cms_web', relation);
  end loop;
end $$;

create function platform.grant_consent(target uuid, signer text, evidence text, evidence_hash text, signed timestamptz, expires timestamptz, fields text[], products uuid[]) returns uuid language plpgsql security definer set search_path = pg_catalog, platform as $$
declare consent uuid; next_version integer;
begin
  if not platform.is_platform_admin() then raise exception 'Platform permission required'; end if;
  perform 1 from platform.tenants where id = target and active for update;
  if not found then raise exception 'Inactive tenant'; end if;
  if signed > now() or expires <= now() or cardinality(fields) = 0 or length(trim(signer)) = 0 or length(trim(evidence)) = 0 then raise exception 'Invalid consent'; end if;
  select coalesce(max(version), 0) + 1 into next_version from platform.consent_agreements where tenant_id = target;
  update platform.consent_agreements set revoked_at = now() where tenant_id = target and revoked_at is null;
  update platform.catalog_products set status = 'withdrawn', data = '{}', reason = 'consent replaced', updated_at = now() where tenant_id = target;
  insert into platform.consent_agreements(tenant_id, version, signed_by, evidence_reference, evidence_sha256, signed_at, valid_until, allowed_fields, product_ids, created_by)
    values(target, next_version, signer, evidence, evidence_hash, signed, expires, fields, products, platform.user_id()) returning id into consent;
  update platform.tenants set scan_cursor = null, next_scan_at = now() where id = target;
  insert into platform.audit_log(tenant_id, actor, operation, outcome, consent_id) values(target, platform.user_id()::text, 'consent_grant', 'success', consent);
  return consent;
end $$;
create function platform.revoke_consent(target uuid) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
begin
  if not platform.is_platform_admin() then raise exception 'Platform permission required'; end if;
  perform 1 from platform.tenants where id = target for update;
  update platform.consent_agreements set revoked_at = now() where tenant_id = target and revoked_at is null;
  update platform.catalog_products set status = 'withdrawn', data = '{}', reason = 'consent revoked', updated_at = now() where tenant_id = target;
  insert into platform.audit_log(tenant_id, actor, operation, outcome, reason) values(target, platform.user_id()::text, 'withdraw', 'success', 'consent revoked');
end $$;
create function platform.set_category_mapping(target uuid, source uuid, destination text) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
begin
  if not platform.is_platform_admin() then raise exception 'Platform permission required'; end if;
  if length(trim(destination)) = 0 then raise exception 'Category is required'; end if;
  insert into platform.category_mappings values(target, source, destination) on conflict(tenant_id, source_category_id) do update set target_category = excluded.target_category;
  update platform.tenants set scan_cursor = null, next_scan_at = now() where id = target;
  insert into platform.audit_log(tenant_id, actor, operation, outcome) values(target, platform.user_id()::text, 'category_mapping', 'success');
end $$;
create function platform.set_moderation_term(word text, enabled boolean) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
begin
  if not platform.is_platform_admin() then raise exception 'Platform permission required'; end if;
  if length(trim(word)) < 1 or length(word) > 100 then raise exception 'Invalid term'; end if;
  insert into platform.moderation_rules values(lower(trim(word)), enabled) on conflict(term) do update set active = excluded.active;
  if enabled then
    update platform.catalog_products set status = 'review', reason = 'moderation rules changed', updated_at = now() where status = 'published';
  end if;
  update platform.tenants set scan_cursor = null, next_scan_at = now();
  insert into platform.audit_log(actor, operation, outcome) values(platform.user_id()::text, 'moderation_update', 'success');
end $$;

revoke execute on all functions in schema platform from public;
grant usage on schema platform to cms_web, cms_sync;
grant execute on function platform.user_id(), platform.is_tenant(uuid), platform.is_member(uuid), platform.is_platform_admin(), platform.resolve_domain(text), platform.consume_rate_limit(text,integer,integer) to cms_web;
grant execute on function platform.grant_consent(uuid,text,text,text,timestamptz,timestamptz,text[],uuid[]), platform.revoke_consent(uuid), platform.set_category_mapping(uuid,uuid,text), platform.set_moderation_term(text,boolean) to cms_web;
