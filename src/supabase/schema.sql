-- Green Pocket Club Store & Inventory
-- Run this entire file in the SQL Editor of a NEW, SEPARATE Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.store_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default 'Staff',
 role text not null default 'staff' check (role in ('owner','staff')),
 created_at timestamptz not null default now()
);
create or replace function public.store_is_owner() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.store_profiles where id=auth.uid() and role='owner');
$$;
create or replace function public.store_is_staff() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.store_profiles where id=auth.uid());
$$;

create table if not exists public.store_products(
 id uuid primary key default gen_random_uuid(),
 name text not null,
 category text not null default 'Other',
 unit text not null default 'piece',
 sale_price numeric(12,2) not null default 0 check(sale_price>=0),
 stock_qty numeric(12,3) not null default 0 check(stock_qty>=0),
 low_stock_level numeric(12,3) not null default 5,
 track_stock boolean not null default true,
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.store_sales(
 id uuid primary key default gen_random_uuid(),
 sale_number text unique not null,
 customer_name text,
 payment_method text not null check(payment_method in ('cash','upi','split')),
 total_amount numeric(12,2) not null check(total_amount>=0),
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.store_sale_items(
 id uuid primary key default gen_random_uuid(),
 sale_id uuid not null references public.store_sales(id) on delete cascade,
 product_id uuid references public.store_products(id),
 product_name_snapshot text not null,
 quantity numeric(12,3) not null check(quantity>0),
 unit_price numeric(12,2) not null check(unit_price>=0),
 line_total numeric(12,2) not null
);
create table if not exists public.store_stock_movements(
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.store_products(id),
 movement_type text not null check(movement_type in ('stock_in','stock_out','adjustment','adjustment_out','sale')),
 quantity numeric(12,3) not null check(quantity>0),
 unit_cost numeric(12,2) not null default 0,
 supplier text,
 notes text,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.store_expenses(
 id uuid primary key default gen_random_uuid(),
 category text not null,
 description text not null,
 amount numeric(12,2) not null check(amount>0),
 payment_method text not null default 'cash' check(payment_method in ('cash','upi','bank')),
 expense_date date not null default current_date,
 vendor text,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create sequence if not exists public.store_receipt_seq;

create or replace function public.store_create_sale(p_payment_method text,p_customer_name text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_sale_id uuid; v_sale_no text; v_total numeric(12,2):=0; v_item jsonb; v_product public.store_products%rowtype; v_qty numeric(12,3); v_price numeric(12,2); v_line numeric(12,2);
begin
 if not public.store_is_staff() then raise exception 'Staff or owner access required'; end if;
 if p_payment_method not in ('cash','upi','split') then raise exception 'Invalid payment method'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Add at least one item'; end if;
 for v_item in select * from jsonb_array_elements(p_items) loop
   select * into v_product from public.store_products where id=(v_item->>'product_id')::uuid and active=true for update;
   if not found then raise exception 'A selected product is unavailable'; end if;
   v_qty:=(v_item->>'quantity')::numeric;
   if v_qty<=0 then raise exception 'Quantity must be positive'; end if;
   if v_product.track_stock and v_product.stock_qty<v_qty then raise exception 'Insufficient stock for %',v_product.name; end if;
   v_price:=coalesce((v_item->>'unit_price')::numeric,v_product.sale_price);
   if v_price<0 then raise exception 'Invalid price'; end if;
   v_total:=v_total+round(v_qty*v_price,2);
 end loop;
 v_sale_no:='GPS-'||to_char(now(),'YYMMDD')||'-'||lpad(nextval('public.store_receipt_seq')::text,5,'0');
 insert into public.store_sales(sale_number,customer_name,payment_method,total_amount,created_by)
 values(v_sale_no,nullif(p_customer_name,''),p_payment_method,v_total,auth.uid()) returning id into v_sale_id;
 for v_item in select * from jsonb_array_elements(p_items) loop
   select * into v_product from public.store_products where id=(v_item->>'product_id')::uuid for update;
   v_qty:=(v_item->>'quantity')::numeric; v_price:=coalesce((v_item->>'unit_price')::numeric,v_product.sale_price); v_line:=round(v_qty*v_price,2);
   insert into public.store_sale_items(sale_id,product_id,product_name_snapshot,quantity,unit_price,line_total)
   values(v_sale_id,v_product.id,v_product.name,v_qty,v_price,v_line);
   if v_product.track_stock then
     update public.store_products set stock_qty=stock_qty-v_qty,updated_at=now() where id=v_product.id;
     insert into public.store_stock_movements(product_id,movement_type,quantity,created_by,notes)
     values(v_product.id,'sale',v_qty,auth.uid(),'Sale '||v_sale_no);
   end if;
 end loop;
 return jsonb_build_object('id',v_sale_id,'sale_number',v_sale_no,'total_amount',v_total);
end $$;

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

alter table public.store_profiles enable row level security;
alter table public.store_products enable row level security;
alter table public.store_sales enable row level security;
alter table public.store_sale_items enable row level security;
alter table public.store_stock_movements enable row level security;
alter table public.store_expenses enable row level security;

create policy "profile self or owner read" on public.store_profiles for select to authenticated using(id=auth.uid() or public.store_is_owner());
create policy "owner manage profiles" on public.store_profiles for all to authenticated using(public.store_is_owner()) with check(public.store_is_owner());
create policy "staff read products" on public.store_products for select to authenticated using(public.store_is_staff());
create policy "owner manage products" on public.store_products for all to authenticated using(public.store_is_owner()) with check(public.store_is_owner());
create policy "staff read sales" on public.store_sales for select to authenticated using(public.store_is_staff());
create policy "staff create sales" on public.store_sales for insert to authenticated with check(public.store_is_staff() and created_by=auth.uid());
create policy "staff read sale items" on public.store_sale_items for select to authenticated using(public.store_is_staff());
create policy "staff read stock movements" on public.store_stock_movements for select to authenticated using(public.store_is_staff());
create policy "staff read expenses" on public.store_expenses for select to authenticated using(public.store_is_staff());
create policy "staff add expenses" on public.store_expenses for insert to authenticated with check(public.store_is_staff() and created_by=auth.uid());
grant execute on function public.store_create_sale(text,text,jsonb) to authenticated;
grant execute on function public.store_record_stock_movement(uuid,text,numeric,numeric,text,text) to authenticated;
grant usage,select on sequence public.store_receipt_seq to authenticated;
