-- Apply this migration in the SQL Editor of the EXISTING Green Pocket Club Store Supabase project.
-- Stock adjustments and manual stock movements are restricted to the owner.
-- Staff sales continue to deduct tracked stock through store_create_sale().
create or replace function public.store_record_stock_movement(p_product_id uuid,p_movement_type text,p_quantity numeric,p_unit_cost numeric default 0,p_supplier text default null,p_notes text default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_product public.store_products%rowtype; v_id uuid; v_delta numeric;
begin
 if not public.store_is_owner() then raise exception 'Owner access required to update stock'; end if;
 if p_movement_type not in ('stock_in','stock_out','adjustment','adjustment_out') or p_quantity<=0 then raise exception 'Invalid stock movement'; end if;
 select * into v_product from public.store_products where id=p_product_id for update;
 if not found then raise exception 'Product not found'; end if;
 v_delta:=case when p_movement_type in ('stock_in','adjustment') then p_quantity else -p_quantity end;
 if v_product.stock_qty+v_delta<0 then raise exception 'Stock cannot become negative'; end if;
 update public.store_products set stock_qty=stock_qty+v_delta,updated_at=now() where id=p_product_id;
 insert into public.store_stock_movements(product_id,movement_type,quantity,unit_cost,supplier,notes,created_by)
 values(p_product_id,p_movement_type,p_quantity,coalesce(p_unit_cost,0),p_supplier,p_notes,auth.uid()) returning id into v_id;
 return v_id;
end $$;
