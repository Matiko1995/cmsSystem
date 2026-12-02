create function platform.mark_form_delivery(target uuid, inquiry uuid, delivery text) returns void language plpgsql security definer set search_path = pg_catalog, platform as $$
declare namespace text;
begin
  if not platform.is_tenant(target) or delivery not in ('sent','failed','pending') then raise exception 'Invalid delivery context'; end if;
  select schema_name into strict namespace from platform.tenants where id = target and active;
  execute format('update %I.inquiries set data = data || jsonb_build_object(''netlifyStatus'', $1::text) where id = $2', namespace) using delivery, inquiry;
end $$;
create function platform.visible_catalog() returns table(tenant_id uuid, source_product_id uuid, category text, data jsonb, updated_at timestamptz) language sql stable security definer set search_path = pg_catalog, platform as $$
  select catalog.tenant_id, catalog.source_product_id, catalog.category, catalog.data, catalog.updated_at
  from platform.catalog_products catalog join platform.consent_agreements consent on consent.id = catalog.consent_id join platform.tenants customer on customer.id = catalog.tenant_id
  where customer.active and catalog.status = 'published' and consent.revoked_at is null and consent.valid_until > now() and consent.signed_at <= now() and consent.version = catalog.consent_version
    and (consent.product_ids is null or catalog.source_product_id = any(consent.product_ids))
  order by catalog.updated_at desc limit 200
$$;
revoke execute on function platform.mark_form_delivery(uuid,uuid,text), platform.visible_catalog() from public;
grant execute on function platform.mark_form_delivery(uuid,uuid,text), platform.visible_catalog() to cms_web;
