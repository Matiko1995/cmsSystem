create or replace function platform.list_auth_users() returns table(id uuid, email text) language sql stable security definer set search_path = pg_catalog, platform, auth as $$
  select users.id, users.email::text from auth.users users
  where platform.is_platform_admin() and users.email is not null
  order by users.email
$$;

create or replace function platform.onboard_tenant(
  target uuid,
  tenant_name text,
  tenant_theme text,
  tenant_template text,
  member uuid,
  domain_host text,
  domain_token text,
  initial_settings jsonb,
  initial_home jsonb,
  verify_immediately boolean default false
) returns text language plpgsql security definer set search_path = pg_catalog, platform, auth as $$
declare namespace text;
begin
  if not platform.is_platform_admin() then raise exception 'Platform permission required'; end if;
  if length(trim(tenant_name)) < 1 or length(tenant_name) > 120 then raise exception 'Invalid tenant name'; end if;
  if tenant_theme <> 'zhongchen' or tenant_template not in ('zhongchen-industrial','enterprise-standard') then raise exception 'Unsupported theme or template'; end if;
  if domain_host <> lower(domain_host) or domain_host ~ '[/@\s]' or length(domain_host) > 253 then raise exception 'Invalid domain'; end if;
  if length(domain_token) < 32 or length(domain_token) > 200 then raise exception 'Invalid verification token'; end if;
  if not exists(select 1 from auth.users where id = member) then raise exception 'Auth user does not exist'; end if;
  if exists(select 1 from platform.tenants where id = target) or exists(select 1 from platform.tenant_domains where hostname = domain_host) then raise exception 'Tenant or domain already exists'; end if;

  namespace := platform.provision_tenant(target, trim(tenant_name), tenant_theme);
  update platform.tenants set template = tenant_template where id = target;
  insert into platform.tenant_memberships(tenant_id,user_id) values(target,member);
  insert into platform.tenant_domains(hostname,tenant_id,verification_token,verified_at)
    values(domain_host,target,domain_token,case when verify_immediately then now() else null end);
  execute format('insert into %I.site_settings(id,data,home) values (1,$1,$2)',namespace) using initial_settings,initial_home;
  insert into platform.audit_log(tenant_id,actor,operation,outcome,reason)
    values(target,platform.user_id()::text,'tenant_onboard','success',domain_host);
  return namespace;
end $$;

create or replace function platform.confirm_tenant_domain(domain_host text, supplied_token text) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
begin
  if not platform.is_platform_admin() then raise exception 'Platform permission required'; end if;
  update platform.tenant_domains set verified_at = now()
    where hostname = lower(domain_host) and verification_token = supplied_token and verified_at is null;
  if not found then raise exception 'Domain or verification token is invalid'; end if;
  insert into platform.audit_log(tenant_id,actor,operation,outcome,reason)
    select tenant_id,platform.user_id()::text,'domain_verify','success',hostname from platform.tenant_domains where hostname = lower(domain_host);
end $$;

revoke execute on function platform.list_auth_users(), platform.onboard_tenant(uuid,text,text,text,uuid,text,text,jsonb,jsonb,boolean), platform.confirm_tenant_domain(text,text) from public;
grant execute on function platform.list_auth_users(), platform.onboard_tenant(uuid,text,text,text,uuid,text,text,jsonb,jsonb,boolean), platform.confirm_tenant_domain(text,text) to cms_web;
