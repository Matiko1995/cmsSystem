create function platform.enqueue_event(target uuid, product uuid, event uuid) returns boolean language plpgsql security definer set search_path = pg_catalog, platform as $$
begin
  if not exists(select 1 from platform.tenants where id = target and active) then return false; end if;
  insert into platform.event_inbox(tenant_id, event_id, product_id) values(target, event, product) on conflict do nothing;
  if not found then return false; end if;
  insert into platform.sync_jobs(tenant_id, product_id) values(target, product) on conflict do nothing;
  insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, event_id) values(target, product, 'sync', 'webhook', 'queued', event);
  return true;
end $$;

create function platform.schedule_sync() returns integer language plpgsql security definer set search_path = pg_catalog, platform as $$
declare tenant record; item record; queued integer := 0; scanned integer; last_id uuid; expired record;
begin
  for expired in select distinct catalog.tenant_id from platform.catalog_products catalog left join platform.consent_agreements consent on consent.id = catalog.consent_id join platform.tenants customer on customer.id = catalog.tenant_id where catalog.status <> 'withdrawn' and (consent.id is null or consent.revoked_at is not null or consent.valid_until <= now() or not customer.active) loop
    update platform.catalog_products set status = 'withdrawn', data = '{}', reason = 'authorization inactive', updated_at = now() where tenant_id = expired.tenant_id;
    insert into platform.audit_log(tenant_id, actor, operation, outcome, reason) values(expired.tenant_id, 'sync', 'withdraw', 'success', 'authorization inactive');
  end loop;
  for tenant in select customer.*, consent.product_ids from platform.tenants customer join platform.consent_agreements consent on consent.tenant_id = customer.id and consent.revoked_at is null and consent.valid_until > now() where customer.active and customer.next_scan_at <= now() order by customer.next_scan_at, customer.id limit 20 for update of customer skip locked loop
    scanned := 0;
    last_id := null;
    for item in execute format('select id from %I.products where ($1::uuid is null or id > $1) and ($2::uuid[] is null or id = any($2)) order by id limit 100', tenant.schema_name) using tenant.scan_cursor, tenant.product_ids loop
      insert into platform.sync_jobs(tenant_id, product_id) values(tenant.id, item.id) on conflict do nothing;
      scanned := scanned + 1;
      queued := queued + 1;
      last_id := item.id;
    end loop;
    for item in execute format('select id, product_id from %I.product_outbox where dispatched_at is null order by id limit 100', tenant.schema_name) loop
      insert into platform.sync_jobs(tenant_id, product_id) values(tenant.id, item.product_id) on conflict do nothing;
      execute format('update %I.product_outbox set dispatched_at = now() where id = $1', tenant.schema_name) using item.id;
    end loop;
    update platform.tenants set scan_cursor = case when scanned = 100 then last_id else null end, next_scan_at = now() + interval '1 minute' where id = tenant.id;
    insert into platform.audit_log(tenant_id, actor, operation, outcome, reason) values(tenant.id, 'sync', 'scan', 'success', scanned::text || ' product ids queued');
  end loop;
  return queued;
end $$;

create function platform.claim_jobs(batch_size integer) returns setof platform.sync_jobs language sql security definer set search_path = pg_catalog, platform as $$
  update platform.sync_jobs set status = 'running', attempts = attempts + 1, lease_until = now() + interval '2 minutes', lease_token = gen_random_uuid()
  where id in (select id from platform.sync_jobs where (status = 'pending' and available_at <= now()) or (status = 'running' and lease_until < now()) order by created_at limit greatest(1, least(batch_size, 20)) for update skip locked) returning *
$$;

create function platform.export_product(target uuid, product uuid, job uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, platform as $$
declare namespace text; consent platform.consent_agreements; source record; filtered jsonb;
begin
  select schema_name into namespace from platform.tenants where id = target and active;
  select * into consent from platform.consent_agreements where tenant_id = target and revoked_at is null and signed_at <= now() and valid_until > now() and (product_ids is null or product = any(product_ids));
  if namespace is null or consent.id is null then
    insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, reason, job_id) values(target, product, 'sync', 'fetch', 'denied', 'no active authorization', job);
    return jsonb_build_object('status', 'withdrawn');
  end if;
  execute format('select revision, status, data, deleted_at from %I.products where id = $1', namespace) into source using product;
  insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, job_id, consent_id) values(target, product, 'sync', 'fetch', 'success', job, consent.id);
  if source.revision is null or source.status <> 'published' or source.deleted_at is not null then return jsonb_build_object('status', 'withdrawn'); end if;
  select coalesce(jsonb_object_agg(key, value), '{}') into filtered from jsonb_each(source.data) where key = any(consent.allowed_fields);
  filtered := filtered - 'cover';
  return jsonb_build_object('status', 'published', 'revision', source.revision, 'consentId', consent.id, 'consentVersion', consent.version, 'data', filtered);
end $$;

create function platform.sync_rules(target uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, platform as $$
  select jsonb_build_object('terms', coalesce((select jsonb_agg(term) from platform.moderation_rules where active), '[]'), 'categories', coalesce((select jsonb_object_agg(source_category_id::text, target_category) from platform.category_mappings where tenant_id = target), '{}'))
$$;

create function platform.finish_job(job uuid, lease uuid, snapshot jsonb, decision text, mapped_category text, digest text, decision_reason text) returns text language plpgsql security definer set search_path = pg_catalog, platform as $$
declare task platform.sync_jobs; consent platform.consent_agreements; namespace text; source record; current_snapshot jsonb;
begin
  select * into task from platform.sync_jobs where id = job and status = 'running' and lease_token = lease and lease_until > now() for update;
  if task.id is null then return 'stale lease'; end if;
  select schema_name into namespace from platform.tenants where id = task.tenant_id and active for update;
  if decision not in ('published','review','withdrawn') then raise exception 'Invalid decision'; end if;
  if snapshot->>'status' <> 'published' and namespace is not null then
    current_snapshot := platform.export_product(task.tenant_id, task.product_id, job);
    if current_snapshot->>'status' = 'published' then
      update platform.sync_jobs set status = 'done', lease_until = null where id = job;
      insert into platform.sync_jobs(tenant_id, product_id) values(task.tenant_id, task.product_id) on conflict do nothing;
      return 'retry';
    end if;
  end if;
  if snapshot->>'status' = 'published' and namespace is not null then
    select * into consent from platform.consent_agreements where id = (snapshot->>'consentId')::uuid and tenant_id = task.tenant_id and version = (snapshot->>'consentVersion')::integer and revoked_at is null and valid_until > now() and (product_ids is null or task.product_id = any(product_ids)) for update;
    if consent.id is not null then
      execute format('select revision, status, deleted_at from %I.products where id = $1 for share', namespace) into source using task.product_id;
      if source.revision is null or source.status <> 'published' or source.deleted_at is not null then decision := 'withdrawn';
      elsif source.revision <> (snapshot->>'revision')::bigint then
        update platform.sync_jobs set status = 'done', lease_until = null where id = job;
        insert into platform.sync_jobs(tenant_id, product_id) values(task.tenant_id, task.product_id) on conflict do nothing;
        insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, reason, job_id) values(task.tenant_id, task.product_id, 'sync', 'sync', 'retry', 'source revision changed', job);
        return 'retry';
      end if;
    else decision := 'withdrawn'; end if;
  else decision := 'withdrawn'; end if;
  if decision <> 'withdrawn' then
    select target_category into mapped_category from platform.category_mappings where tenant_id = task.tenant_id and source_category_id::text = snapshot->'data'->>'categoryId';
    if mapped_category is null then decision := 'review'; decision_reason := 'category mapping required'; end if;
    if exists(select 1 from platform.moderation_rules where active and position(lower(normalize(term, NFKC)) in lower(normalize(regexp_replace((snapshot->'data')::text, '<[^>]*>', '', 'g'), NFKC))) > 0) then
      decision := 'review'; decision_reason := 'prohibited term detected at publication';
    end if;
  end if;
  insert into platform.catalog_products(tenant_id, source_product_id, source_revision, consent_id, consent_version, data, category, fingerprint, status, reason)
    values(task.tenant_id, task.product_id, coalesce((snapshot->>'revision')::bigint, 0), consent.id, consent.version, case when decision = 'withdrawn' then '{}'::jsonb else snapshot->'data' end, mapped_category, digest, decision, decision_reason)
    on conflict(tenant_id, source_product_id) do update set source_revision = excluded.source_revision, consent_id = excluded.consent_id, consent_version = excluded.consent_version, data = excluded.data, category = excluded.category, fingerprint = excluded.fingerprint, status = excluded.status, reason = excluded.reason, updated_at = now();
  update platform.sync_jobs set status = 'done', lease_until = null where id = job;
  insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, reason, job_id, consent_id) values(task.tenant_id, task.product_id, 'sync', case when decision = 'withdrawn' then 'withdraw' else 'sync' end, decision, decision_reason, job, consent.id);
  return decision;
end $$;

create function platform.fail_job(job uuid, lease uuid, failure text) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
declare task platform.sync_jobs;
begin
  select * into task from platform.sync_jobs where id = job and lease_token = lease and status = 'running' for update;
  if task.id is null then return; end if;
  update platform.sync_jobs set status = 'failed', lease_until = null, last_error = left(failure, 200) where id = job;
  if task.attempts < 5 then
    insert into platform.sync_jobs(tenant_id, product_id, attempts, available_at) values(task.tenant_id, task.product_id, task.attempts, now() + make_interval(secs => power(2, task.attempts)::integer * 30)) on conflict do nothing;
  end if;
  insert into platform.audit_log(tenant_id, product_id, actor, operation, outcome, reason, job_id) values(task.tenant_id, task.product_id, 'sync', 'sync', 'failed', left(failure, 200), job);
end $$;

revoke execute on all functions in schema platform from public;
grant execute on function platform.enqueue_event(uuid,uuid,uuid), platform.schedule_sync(), platform.claim_jobs(integer), platform.export_product(uuid,uuid,uuid), platform.sync_rules(uuid), platform.finish_job(uuid,uuid,jsonb,text,text,text,text), platform.fail_job(uuid,uuid,text) to cms_sync;
