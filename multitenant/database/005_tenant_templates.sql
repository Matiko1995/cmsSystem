alter table platform.tenants add column if not exists template text not null default 'zhongchen-industrial';

alter table platform.tenants drop constraint if exists tenants_template_check;
alter table platform.tenants add constraint tenants_template_check check (template in ('zhongchen-industrial', 'enterprise-standard'));

drop function if exists platform.resolve_domain(text);
create function platform.resolve_domain(request_host text) returns table(id uuid, schema_name text, name text, theme text, template text) language sql stable security definer set search_path = pg_catalog, platform as $$
  select tenant.id, tenant.schema_name, tenant.name, tenant.theme, tenant.template
  from platform.tenants tenant
  join platform.tenant_domains domain on domain.tenant_id = tenant.id
  where domain.hostname = lower(request_host) and domain.verified_at is not null and tenant.active
$$;

create or replace function platform.set_tenant_template(target uuid, selected_template text) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
begin
  if not platform.is_member(target) then raise exception 'Tenant membership required'; end if;
  if selected_template not in ('zhongchen-industrial', 'enterprise-standard') then raise exception 'Unsupported template'; end if;
  update platform.tenants set template = selected_template where id = target and active;
  if not found then raise exception 'Inactive tenant'; end if;
  insert into platform.audit_log(tenant_id, actor, operation, outcome, reason)
    values(target, platform.user_id()::text, 'template_change', 'success', selected_template);
end $$;

revoke execute on function platform.resolve_domain(text), platform.set_tenant_template(uuid,text) from public;
grant execute on function platform.resolve_domain(text), platform.set_tenant_template(uuid,text) to cms_web;
