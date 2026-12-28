import React, { useEffect, useMemo, useState } from 'react';
import { supabase, configured } from './lib/supabase';
import { ShoppingBasket, LayoutDashboard, Package, ArrowDownUp, ReceiptText, Wallet, LogOut, Plus, Search, Printer, RefreshCw, CircleAlert, Coffee } from 'lucide-react';

type Tab='dashboard'|'sales'|'products'|'stock'|'expenses'|'reports';
type Product={id:string;name:string;category:string;unit:string;sale_price:number;stock_qty:number;low_stock_level:number;active:boolean;track_stock:boolean};
type SaleLine={product_id:string;name:string;qty:number;price:number};
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n||0);
const today=()=>new Date().toISOString().slice(0,10);
export default function App(){
 const [session,setSession]=useState<any>(null),[profile,setProfile]=useState<any>(null),[tab,setTab]=useState<Tab>('dashboard');
 const [products,setProducts]=useState<Product[]>([]),[sales,setSales]=useState<any[]>([]),[expenses,setExpenses]=useState<any[]>([]),[movements,setMovements]=useState<any[]>([]);
 const [loading,setLoading]=useState(false),[notice,setNotice]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [search,setSearch]=useState(''),[cart,setCart]=useState<SaleLine[]>([]),[pay,setPay]=useState('cash'),[customer,setCustomer]=useState('');
 const [showProduct,setShowProduct]=useState(false),[showStock,setShowStock]=useState(false),[showExpense,setShowExpense]=useState(false);
 const [editingProduct,setEditingProduct]=useState<Product|null>(null);
const [editForm,setEditForm]=useState({name:'',category:'Beverages',unit:'piece',sale_price:'',low_stock_level:'5'});
 const [productForm,setProductForm]=useState({name:'',category:'Beverages',unit:'piece',sale_price:'',stock_qty:'0',low_stock_level:'5',track_stock:true});
 const [stockForm,setStockForm]=useState({product_id:'',movement_type:'stock_in',quantity:'',unit_cost:'',supplier:'',notes:''});
 const [expenseForm,setExpenseForm]=useState({category:'Utilities',description:'',amount:'',payment_method:'cash',expense_date:today(),vendor:''});
 const [period,setPeriod]=useState(today());
 useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{if(session)loadAll()},[session]);
 async function loadAll(){if(!supabase)return;setLoading(true);const [p,s,e,m,pr]=await Promise.all([
  supabase.from('store_products').select('*').order('name'),
  supabase.from('store_sales').select('*, store_sale_items(*)').order('created_at',{ascending:false}).limit(150),
  supabase.from('store_expenses').select('*').order('expense_date',{ascending:false}).limit(150),
  supabase.from('store_stock_movements').select('*,store_products(name)').order('created_at',{ascending:false}).limit(100),
  supabase.from('store_profiles').select('*').eq('id',session.user.id).maybeSingle()
 ]);
  if(p.error)setNotice(p.error.message);else setProducts(p.data||[]);
  setSales(s.data||[]);setExpenses(e.data||[]);setMovements(m.data||[]);setProfile(pr.data);setLoading(false);
 }
 async function login(e:any){e.preventDefault();if(!supabase)return;const {error}=await supabase.auth.signInWithPassword({email,password});if(error)setNotice(error.message)}
 async function logout(){await supabase?.auth.signOut();setCart([]);setProfile(null)}
 async function addProduct(e:any){e.preventDefault();if(profile?.role!=='owner'){setNotice('Owner access required to add products');return;}if(!supabase)return;const {error}=await supabase.from('store_products').insert({...productForm,sale_price:Number(productForm.sale_price),stock_qty:Number(productForm.stock_qty),low_stock_level:Number(productForm.low_stock_level)});if(error)setNotice(error.message);else{setNotice('Product added');setShowProduct(false);setProductForm({name:'',category:'Beverages',unit:'piece',sale_price:'',stock_qty:'0',low_stock_level:'5',track_stock:true});loadAll()}}
 async function updateProduct(e:any){
 e.preventDefault();
 if(profile?.role!=='owner'){
  setNotice('Owner access required to edit products');
  return;
 }
 if(!supabase||!editingProduct)return;

 const {error}=await supabase.from('store_products').update({
  name:editForm.name,
  category:editForm.category,
  unit:editForm.unit,
  sale_price:Number(editForm.sale_price),
  low_stock_level:Number(editForm.low_stock_level)
 }).eq('id',editingProduct.id);

 if(error){
  setNotice(error.message);
 }else{
  setNotice('Product updated successfully');
  setEditingProduct(null);
  await loadAll();
 }
}
 function addToCart(p:Product){setCart(c=>{const old=c.find(x=>x.product_id===p.id);return old?c.map(x=>x.product_id===p.id?{...x,qty:x.qty+1}:x):[...c,{product_id:p.id,name:p.name,qty:1,price:p.sale_price}]})}
 const total=cart.reduce((a,b)=>a+b.qty*b.price,0);
 async function checkout(){if(!supabase||!cart.length)return;setLoading(true);const {data,error}=await supabase.rpc('store_create_sale',{p_payment_method:pay,p_customer_name:customer||null,p_items:cart.map(x=>({product_id:x.product_id,quantity:x.qty,unit_price:x.price}))});setLoading(false);if(error){setNotice(error.message);return}setNotice(`Sale ${data?.sale_number||''} recorded successfully`);setCart([]);setCustomer('');await loadAll()}
 async function addStock(e:any){e.preventDefault();if(!supabase)return;const {error}=await supabase.rpc('store_record_stock_movement',{p_product_id:stockForm.product_id,p_movement_type:stockForm.movement_type,p_quantity:Number(stockForm.quantity),p_unit_cost:Number(stockForm.unit_cost||0),p_supplier:stockForm.supplier||null,p_notes:stockForm.notes||null});if(error)setNotice(error.message);else{setNotice('Stock movement recorded');setShowStock(false);loadAll()}}
 async function addExpense(e:any){e.preventDefault();if(!supabase)return;const {error}=await supabase.from('store_expenses').insert({...expenseForm,amount:Number(expenseForm.amount),created_by:session.user.id});if(error)setNotice(error.message);else{setNotice('Expense saved');setShowExpense(false);loadAll()}}
 const filtered=useMemo(()=>products.filter(p=>p.active&&p.name.toLowerCase().includes(search.toLowerCase())),[products,search]);
 const daySales=sales.filter(s=>String(s.created_at).slice(0,10)===period),dayExpenses=expenses.filter(e=>e.expense_date===period);
 const salesTotal=daySales.reduce((a,s)=>a+Number(s.total_amount),0),expenseTotal=dayExpenses.reduce((a,e)=>a+Number(e.amount),0);
 if(!configured)return <main className="setup"><div className="brand-mark"><Coffee size={28}/></div><h1>Green Pocket</h1><h2>Club Store & Inventory</h2><p>Connect your new Supabase project to get started.</p><ol><li>Copy <code>.env.example</code> to <code>.env</code>.</li><li>Add your Supabase Project URL and publishable/anon key.</li><li>Run <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li><li>Restart the development server.</li></ol></main>;
 if(!session)return <main className="login-wrap"><form className="login-card" onSubmit={login}><div className="brand-mark"><Coffee size={30}/></div><h1>Green Pocket</h1><p className="muted">Club Store & Inventory</p><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label><button className="primary full">Sign in</button>{notice&&<p className="error">{notice}</p>}<small>Use an account created in your new Supabase project.</small></form></main>;
 const nav=[['dashboard','Overview',LayoutDashboard],['sales','New Sale',ShoppingBasket],['products','Products',Package],['stock','Stock Register',ArrowDownUp],['expenses','Expenses',Wallet],['reports','Reports',ReceiptText]] as const;
 return <div className="app"><aside className="sidebar"><div className="brand"><div className="brand-mark"><Coffee/></div><div><b>GREEN POCKET</b><small>CLUB STORE</small></div></div><nav>{nav.map(([id,label,Icon])=><button key={id} className={tab===id?'nav active':'nav'} onClick={()=>setTab(id)}><Icon size={18}/>{label}</button>)}</nav><div className="side-bottom"><div className="user"><span className="avatar">{(profile?.full_name||session.user.email||'G')[0].toUpperCase()}</span><div><b>{profile?.full_name||'Club Staff'}</b><small>{profile?.role||'staff'}</small></div></div><button className="nav" onClick={logout}><LogOut size={18}/>Sign out</button></div></aside>
 <main className="main"><header><div><span className="eyebrow">GREEN POCKET SNOOKER ZONE</span><h1>{nav.find(x=>x[0]===tab)?.[1]}</h1></div><div className="header-right"><span className="status-dot"/> Store system <button className="icon-btn" onClick={loadAll} title="Refresh"><RefreshCw size={17}/></button></div></header>
 {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}<button>×</button></div>}
 {loading&&<div className="loading">Updating records…</div>}
 {tab==='dashboard'&&<><div className="welcome"><div><h2>Welcome back</h2><p>Here is your store activity for the selected day.</p></div><input type="date" value={period} onChange={e=>setPeriod(e.target.value)}/></div><div className="stats"><Stat title="Sales" value={money(salesTotal)} sub={`${daySales.length} transactions`} icon={<ShoppingBasket/>}/><Stat title="Expenses" value={money(expenseTotal)} sub={`${dayExpenses.length} entries`} icon={<Wallet/>}/><Stat title="Net after expenses" value={money(salesTotal-expenseTotal)} sub="Sales less recorded expenses" icon={<ReceiptText/>}/><Stat title="Low stock items" value={String(products.filter(p=>p.active&&p.track_stock&&p.stock_qty<=p.low_stock_level).length)} sub="At or below reorder level" icon={<CircleAlert/>}/></div><div className="columns"><section className="panel"><div className="panel-head"><h3>Recent sales</h3><button className="text-btn" onClick={()=>setTab('reports')}>View reports</button></div><SalesTable sales={sales.slice(0,6)}/></section><section className="panel"><div className="panel-head"><h3>Low stock alert</h3><button className="text-btn" onClick={()=>setTab('products')}>View products</button></div>{products.filter(p=>p.active&&p.track_stock&&p.stock_qty<=p.low_stock_level).slice(0,8).map(p=><div className="low-row" key={p.id}><span>{p.name}</span><b>{p.stock_qty} {p.unit}</b></div>)}{!products.some(p=>p.active&&p.track_stock&&p.stock_qty<=p.low_stock_level)&&<p className="muted">No low-stock alerts.</p>}</section></div></>}
 {tab==='sales'&&<div className="columns sales-layout"><section className="panel"><div className="panel-head"><h3>Choose products</h3><div className="search"><Search size={16}/><input placeholder="Search products" value={search} onChange={e=>setSearch(e.target.value)}/></div></div><div className="product-grid">{filtered.map(p=><button className="product-tile" key={p.id} onClick={()=>addToCart(p)}><span className="tile-icon"><Package/></span><b>{p.name}</b><strong>{money(p.sale_price)}</strong><small>{p.track_stock?`${p.stock_qty} ${p.unit} available`:'Stock not tracked'}</small></button>)}</div>{!filtered.length&&<p className="muted">No active products found. Add products in Products.</p>}</section><section className="panel cart"><div className="panel-head"><h3>Current sale</h3><button className="text-btn" onClick={()=>setCart([])}>Clear</button></div>{cart.map(item=><div className="cart-row" key={item.product_id}><div><b>{item.name}</b><small>{money(item.price)} each</small></div><div className="qty"><button onClick={()=>setCart(c=>c.map(x=>x.product_id===item.product_id?{...x,qty:Math.max(1,x.qty-1)}:x))}>−</button>{item.qty}<button onClick={()=>setCart(c=>c.map(x=>x.product_id===item.product_id?{...x,qty:x.qty+1}:x))}>+</button></div><b>{money(item.qty*item.price)}</b></div>)}{!cart.length&&<p className="empty">Your sale is empty. Select products to begin.</p>}<label>Customer name (optional)<input value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Customer / table reference"/></label><label>Payment method<select value={pay} onChange={e=>setPay(e.target.value)}><option value="cash">Cash</option><option value="upi">UPI</option><option value="split">Split payment</option></select></label><div className="total"><span>Total</span><b>{money(total)}</b></div><button className="primary full" disabled={!cart.length||loading} onClick={checkout}>Complete sale</button><small className="muted">Stock is deducted automatically when the sale is recorded.</small></section></div>}
 
{tab==='products'&&<section className="panel"><div className="panel-head"><div><h3>Product catalogue</h3><p className="muted">Manage sale items, prices and stock thresholds.</p></div>{profile?.role==='owner'&&<div style={{display:'flex',gap:'10px',flexWrap:'wrap'}}><button className="secondary" onClick={()=>setShowStock(true)}><ArrowDownUp size={16}/> Update Existing Stock</button><button className="primary" onClick={()=>setShowProduct(true)}><Plus size={16}/> Add product</button></div>}</div><div className="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Sale price</th><th>Stock</th><th>Reorder at</th><th>Status</th><th>Action</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td><b>{p.name}</b><small>{p.unit}</small></td><td>{p.category}</td><td>{money(p.sale_price)}</td><td>{p.track_stock?p.stock_qty:'Not tracked'}</td><td>{p.track_stock?p.low_stock_level:'—'}</td><td><span className={p.active?'pill good':'pill'}>{p.active?'Active':'Inactive'}</span></td>
<td>{profile?.role==='owner'&&<button className="secondary" onClick={()=>{
setEditingProduct(p);
setEditForm({
name:p.name,
category:p.category,
unit:p.unit,
sale_price:String(p.sale_price),
low_stock_level:String(p.low_stock_level)
});
}}>Edit</button>}</td></tr>)}</tbody></table></div></section>}


 {tab==='stock'&&<section className="panel"><div className="panel-head"><div><h3>Stock register</h3><p className="muted">Record stock purchases, usage, wastage and corrections.</p></div>{profile?.role==='owner'&&<button className="primary" onClick={()=>setShowStock(true)}><Plus size={16}/> Record movement</button>}</div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Movement</th><th>Quantity</th><th>Unit cost</th><th>Supplier / notes</th></tr></thead><tbody>{movements.map(m=><tr key={m.id}><td>{new Date(m.created_at).toLocaleString('en-IN')}</td><td>{m.store_products?.name||'—'}</td><td>{m.movement_type}</td><td>{m.quantity}</td><td>{money(m.unit_cost||0)}</td><td>{m.supplier||m.notes||'—'}</td></tr>)}</tbody></table></div></section>}
 {tab==='expenses'&&<section className="panel"><div className="panel-head"><div><h3>Operating expenses</h3><p className="muted">Track utilities, supplies, purchases and other costs.</p></div><button className="primary" onClick={()=>setShowExpense(true)}><Plus size={16}/> Add expense</button></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th>Payment</th><th>Amount</th></tr></thead><tbody>{expenses.map(e=><tr key={e.id}><td>{e.expense_date}</td><td>{e.category}</td><td>{e.description}</td><td>{e.vendor||'—'}</td><td>{e.payment_method}</td><td><b>{money(e.amount)}</b></td></tr>)}</tbody></table></div></section>}
 {tab==='reports'&&<><div className="welcome"><div><h2>Sales & expense report</h2><p>Choose a date to review recorded activity.</p></div><input type="date" value={period} onChange={e=>setPeriod(e.target.value)}/></div><div className="stats"><Stat title="Gross sales" value={money(salesTotal)} sub={`${daySales.length} sales`} icon={<ShoppingBasket/>}/><Stat title="Expenses" value={money(expenseTotal)} sub={`${dayExpenses.length} expenses`} icon={<Wallet/>}/><Stat title="Net" value={money(salesTotal-expenseTotal)} sub="Before other adjustments" icon={<ReceiptText/>}/></div><section className="panel"><div className="panel-head"><h3>Sales transactions — {period}</h3><button className="secondary" onClick={()=>window.print()}><Printer size={16}/> Print report</button></div><SalesTable sales={daySales}/></section><section className="panel"><h3>Expenses — {period}</h3><div className="table-wrap"><table><thead><tr><th>Category</th><th>Description</th><th>Amount</th></tr></thead><tbody>{dayExpenses.map(e=><tr key={e.id}><td>{e.category}</td><td>{e.description}</td><td>{money(e.amount)}</td></tr>)}</tbody></table></div></section></>}
 </main>
 {editingProduct&&profile?.role==='owner'&&<Modal title="Edit product" close={()=>setEditingProduct(null)}>
<form onSubmit={updateProduct}>
<label>Product name
<input required value={editForm.name} onChange={e=>setEditForm({...editForm,name:e.target.value})}/>
</label>
<label>Category
<select value={editForm.category} onChange={e=>setEditForm({...editForm,category:e.target.value})}>
<option>Beverages</option>
<option>Snacks</option>
<option>Tea & Coffee</option>
<option>Ingredients</option>
<option>Other</option>
</select>
</label>
<label>Unit
<input value={editForm.unit} onChange={e=>setEditForm({...editForm,unit:e.target.value})}/>
</label>
<label>Selling price (₹)
<input type="number" min="0.01" step="0.01" required value={editForm.sale_price} onChange={e=>setEditForm({...editForm,sale_price:e.target.value})}/>
</label>
<label>Low-stock alert level
<input type="number" min="0" step="0.001" value={editForm.low_stock_level} onChange={e=>setEditForm({...editForm,low_stock_level:e.target.value})}/>
</label>
<button className="primary full">Save changes</button>
</form>
</Modal>}{showProduct&&<Modal title="Add product" close={()=>setShowProduct(false)}><form onSubmit={addProduct}><label>Product name<input required value={productForm.name} onChange={e=>setProductForm({...productForm,name:e.target.value})}/></label><div className="form-grid"><label>Category<select value={productForm.category} onChange={e=>setProductForm({...productForm,category:e.target.value})}><option>Beverages</option><option>Snacks</option><option>Tea & Coffee</option><option>Ingredients</option><option>Other</option></select></label><label>Unit<input value={productForm.unit} onChange={e=>setProductForm({...productForm,unit:e.target.value})} placeholder="piece, packet, kg, litre"/></label><label>Selling price (₹)<input type="number" min="0" step=".01" required value={productForm.sale_price} onChange={e=>setProductForm({...productForm,sale_price:e.target.value})}/></label><label>Opening stock<input type="number" min="0" step=".001" value={productForm.stock_qty} onChange={e=>setProductForm({...productForm,stock_qty:e.target.value})}/></label><label>Low-stock alert level<input type="number" min="0" step=".001" value={productForm.low_stock_level} onChange={e=>setProductForm({...productForm,low_stock_level:e.target.value})}/></label></div><label className="check"><input type="checkbox" checked={productForm.track_stock} onChange={e=>setProductForm({...productForm,track_stock:e.target.checked})}/> Track stock for this item</label><button className="primary full">Save product</button></form></Modal>}
 {showStock&&<Modal title="Record stock movement" close={()=>setShowStock(false)}><form onSubmit={addStock}><label>Product<select required value={stockForm.product_id} onChange={e=>setStockForm({...stockForm,product_id:e.target.value})}><option value="">Select product</option>{products.map(p=><option value={p.id}>{p.name}</option>)}</select></label><label>Movement type<select value={stockForm.movement_type} onChange={e=>setStockForm({...stockForm,movement_type:e.target.value})}><option value="stock_in">Stock received / purchase</option><option value="stock_out">Consumed / wastage</option><option value="adjustment">Stock adjustment (add)</option><option value="adjustment_out">Stock adjustment (subtract)</option></select></label><div className="form-grid"><label>Quantity<input type="number" min=".001" step=".001" required value={stockForm.quantity} onChange={e=>setStockForm({...stockForm,quantity:e.target.value})}/></label><label>Unit cost (₹)<input type="number" min="0" step=".01" value={stockForm.unit_cost} onChange={e=>setStockForm({...stockForm,unit_cost:e.target.value})}/></label></div><label>Supplier<input value={stockForm.supplier} onChange={e=>setStockForm({...stockForm,supplier:e.target.value})}/></label><label>Notes<input value={stockForm.notes} onChange={e=>setStockForm({...stockForm,notes:e.target.value})}/></label><button className="primary full">Save movement</button></form></Modal>}
 {showExpense&&<Modal title="Add expense" close={()=>setShowExpense(false)}><form onSubmit={addExpense}><div className="form-grid"><label>Date<input type="date" required value={expenseForm.expense_date} onChange={e=>setExpenseForm({...expenseForm,expense_date:e.target.value})}/></label><label>Category<select value={expenseForm.category} onChange={e=>setExpenseForm({...expenseForm,category:e.target.value})}><option>Utilities</option><option>Stock purchase</option><option>Supplies</option><option>Maintenance</option><option>Staff</option><option>Other</option></select></label></div><label>Description<input required value={expenseForm.description} onChange={e=>setExpenseForm({...expenseForm,description:e.target.value})}/></label><div className="form-grid"><label>Amount (₹)<input type="number" min=".01" step=".01" required value={expenseForm.amount} onChange={e=>setExpenseForm({...expenseForm,amount:e.target.value})}/></label><label>Payment method<select value={expenseForm.payment_method} onChange={e=>setExpenseForm({...expenseForm,payment_method:e.target.value})}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option></select></label></div><label>Vendor / paid to<input value={expenseForm.vendor} onChange={e=>setExpenseForm({...expenseForm,vendor:e.target.value})}/></label><button className="primary full">Save expense</button></form></Modal>}
 </div>
}
function Stat({title,value,sub,icon}:any){return <div className="stat"><span className="stat-icon">{icon}</span><small>{title}</small><strong>{value}</strong><span className="muted">{sub}</span></div>}
function SalesTable({sales}:any){return <div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Date & time</th><th>Customer</th><th>Payment</th><th>Total</th><th>Receipt</th></tr></thead><tbody>{sales.map((s:any)=><tr key={s.id}><td><b>{s.sale_number}</b></td><td>{new Date(s.created_at).toLocaleString('en-IN')}</td><td>{s.customer_name||'Walk-in'}</td><td>{s.payment_method}</td><td><b>{money(s.total_amount)}</b></td><td><button className="tiny" onClick={()=>printReceipt(s)}><Printer size={14}/> Print</button></td></tr>)}</tbody></table>{!sales.length&&<p className="empty">No transactions recorded for this date.</p>}</div>}
function printReceipt(s:any){const w=window.open('','_blank','width=420,height=650');if(!w)return;const items=(s.store_sale_items||[]).map((i:any)=>`<tr><td>${i.product_name_snapshot}</td><td>${i.quantity}</td><td>₹${Number(i.line_total).toFixed(2)}</td></tr>`).join('');w.document.write(`<html><head><title>Receipt ${s.sale_number}</title><style>body{font:14px Arial;padding:24px;color:#17251d}h2{text-align:center;margin:0}p{text-align:center;margin:5px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}.total{text-align:right;font-weight:bold;font-size:18px;margin-top:20px}</style></head><body><h2>GREEN POCKET</h2><p>Snooker Zone — Club Store</p><hr/><p>Receipt: ${s.sale_number}</p><p>${new Date(s.created_at).toLocaleString('en-IN')}</p><p>Customer: ${s.customer_name||'Walk-in'}</p><table><tr><th>Item</th><th>Qty</th><th>Amount</th></tr>${items}</table><div class="total">Total: ₹${Number(s.total_amount).toFixed(2)}</div><p>Payment: ${s.payment_method}</p><p>Thank you. Visit again!</p><script>window.print()</script></body></html>`);w.document.close()}
function Modal({title,close,children}:any){return <div className="modal-backdrop" onMouseDown={close}><div className="modal" onMouseDown={e=>e.stopPropagation()}><div className="panel-head"><h3>{title}</h3><button className="close" onClick={close}>×</button></div>{children}</div></div>}
