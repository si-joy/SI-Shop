import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, PackageSearch, LayoutGrid, List, X, ShoppingCart } from "lucide-react";
import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";
import { optimizeImage, imageSrcSet } from "../lib/image";
import "./ShopCatalog.css";

const money = n => `৳${Number(n || 0).toLocaleString("en-BD")}`;
const categoryName = p => String(p.category || "").trim() || "Uncategorized";
const categoryKey = p => categoryName(p).toLowerCase();
const discount = p => Number(p.regularPrice) > Number(p.price) ? Math.round(100 * (1 - Number(p.price) / Number(p.regularPrice))) : 0;
const sorts = { default: "Newest first", "price-low": "Price: low to high", "price-high": "Price: high to low", name: "Name: A–Z", discount: "Biggest discount" };

function CatalogCard({ product: p, addToCart }) {
  const available = Number(p.stock) > 0;
  function add(e) {
    if (!available) return;
    const img = e.currentTarget.closest("article")?.querySelector("img");
    const cart = document.getElementById("navbar-cart");
    const startRect = img?.getBoundingClientRect();
    const endRect = cart?.getBoundingClientRect();
    addToCart(p);
    if (startRect && endRect) window.dispatchEvent(new CustomEvent("si-shop:fly-to-cart", { detail: { image: p.image, startRect, endRect } }));
  }
  return <article className="sc-card">
    <Link className="sc-media" to={`/product/${p.slug}`} aria-label={p.name}>
      {p.image ? <img src={optimizeImage(p.image, 480)} srcSet={imageSrcSet(p.image, 480)} alt={p.name} loading="lazy" /> : <PackageSearch size={36} />}
      <div className="sc-badges">{discount(p)>0 && <span>{discount(p)}% OFF</span>}{p.isBestSeller && <span className="sc-best">Best seller</span>}</div>
      {!available && <span className="sc-stock">Out of stock</span>}
    </Link>
    <div className="sc-card-info"><span className="sc-muted sc-category">{categoryName(p)}</span><Link className="sc-name" to={`/product/${p.slug}`}>{p.name}</Link>
      <div className="sc-price"><strong>{money(p.price)}</strong>{discount(p)>0 && <del>{money(p.regularPrice)}</del>}</div>
      <button type="button" className="sc-primary" disabled={!available} onClick={add}>{available ? <><ShoppingCart size={15}/> Add to cart</> : "Out of stock"}</button>
    </div>
  </article>;
}
export default function Shop() {
  const { addToCart } = useCart();
  const { products = [], productsLoading, productsError } = useAdminData();
  const [params, setParams] = useSearchParams();
  const search = params.get("q") || "";
  const [cats, setCats] = useState([]), [stocks, setStocks] = useState([]), [min, setMin] = useState(""), [max, setMax] = useState(""), [off, setOff] = useState([]), [sort, setSort] = useState("default"), [view, setView] = useState("grid"), [mobile, setMobile] = useState(false);
  const active = useMemo(() => products.filter(p => p.isActive === true), [products]);
  const categories = useMemo(() => { const m = new Map(); active.forEach(p => { const key = categoryKey(p); const item = m.get(key) || {key, name: categoryName(p), count:0}; item.count++; m.set(key,item); }); return [...m.values()].sort((a,b)=>a.name.localeCompare(b.name)); }, [active]);
  const bounds = useMemo(() => {const a=active.map(p=>Number(p.price)).filter(Number.isFinite); return a.length ? [Math.floor(Math.min(...a)),Math.ceil(Math.max(...a))] : [0,0];},[active]);
  const updateSearch = value => { const next = new URLSearchParams(params); if(value) next.set("q",value); else next.delete("q"); setParams(next,{replace:true}); };
  const toggle = (setter, value) => setter(old => old.includes(value) ? old.filter(x=>x!==value) : [...old,value]);
  const reset = () => {setCats([]);setStocks([]);setMin("");setMax("");setOff([]);setSort("default");updateSearch("");};
  const filtered = useMemo(() => {
    const q=search.trim().toLowerCase();
    const list=active.filter(p => (!q || [p.name,p.shortDescription,categoryName(p)].some(v=>String(v||"").toLowerCase().includes(q))) && (!cats.length || cats.includes(categoryKey(p))) && (!stocks.length || stocks.includes(Number(p.stock)>0?"in":"out")) && (min==="" || Number(p.price)>=Number(min)) && (max==="" || Number(p.price)<=Number(max)) && (!off.length || off.some(v=>v===10?discount(p)>=10&&discount(p)<30:discount(p)>=30)));
    const compare = sort==="price-low"?(a,b)=>a.price-b.price:sort==="price-high"?(a,b)=>b.price-a.price:sort==="name"?(a,b)=>a.name.localeCompare(b.name):sort==="discount"?(a,b)=>discount(b)-discount(a):(a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0);
    return list.sort(compare);
  },[active,search,cats,stocks,min,max,off,sort]);
  const chips = [...cats.map(c=>[categories.find(x=>x.key===c)?.name||c,()=>toggle(setCats,c)]),...stocks.map(s=>[s==="in"?"In stock":"Out of stock",()=>toggle(setStocks,s)]),...off.map(o=>[o===10?"10–29% off":"30% or more",()=>toggle(setOff,o)]),...(min!==""||max!==""?[[`${min===""?money(bounds[0]):money(min)} – ${max===""?money(bounds[1]):money(max)}`,()=>{setMin("");setMax("");}]]:[]),...(sort!=="default"?[[sorts[sort],()=>setSort("default")]]:[]),...(search?[[search,()=>updateSearch("")]]:[])];
  const check=(label,checked,onChange,count)=><label className="sc-check"><input type="checkbox" checked={checked} onChange={onChange}/><span>{label}</span>{count!==undefined&&<small>{count}</small>}</label>;
  return <main className="sc-shop">
    <section className="sc-heading"><div className="sc-container"><nav aria-label="Breadcrumb"><Link to="/">Home</Link> / <span>Shop</span> / All products</nav><h1>All products <small>{active.length} items</small></h1><p>Discover lighting, gadgets and everyday essentials.</p></div></section>
    <div className="sc-container sc-layout">
      <button className="sc-control sc-mobile-toggle" aria-expanded={mobile} onClick={()=>setMobile(v=>!v)}><SlidersHorizontal size={17}/> Filters {mobile?"−":"+"}</button>
      <aside className={`sc-filters ${mobile?"sc-open":""}`} aria-label="Product filters">
        <div className="sc-filter-head"><strong>Filters</strong><button className="sc-control" onClick={reset}>Clear all</button></div>
        <details open><summary>Categories</summary><button className={`sc-all ${!cats.length?"sc-selected":""}`} onClick={()=>setCats([])}>All products <span>{active.length}</span></button>{categories.map(c=><div key={c.key}>{check(c.name,cats.includes(c.key),()=>toggle(setCats,c.key),c.count)}</div>)}</details>
        <details open><summary>Availability</summary>{check("In stock",stocks.includes("in"),()=>toggle(setStocks,"in"),active.filter(p=>Number(p.stock)>0).length)}{check("Out of stock",stocks.includes("out"),()=>toggle(setStocks,"out"),active.filter(p=>Number(p.stock)<=0).length)}</details>
        <details open><summary>Price range</summary><div className="sc-range-label"><span>{money(bounds[0])}</span><span>{money(bounds[1])}</span></div><input aria-label="Maximum price" type="range" min={bounds[0]} max={bounds[1]} value={max===""?bounds[1]:Math.min(bounds[1],Math.max(bounds[0],Number(max)))} onChange={e=>setMax(e.target.value)} disabled={bounds[0]===bounds[1]}/><div className="sc-price-fields"><label>Min<input type="number" min="0" value={min} placeholder={String(bounds[0])} onChange={e=>setMin(e.target.value)}/></label><label>Max<input type="number" min="0" value={max} placeholder={String(bounds[1])} onChange={e=>setMax(e.target.value)}/></label></div>{min!==""&&max!==""&&Number(min)>Number(max)&&<p className="sc-muted" role="alert">Minimum exceeds maximum.</p>}</details>
        <details open><summary>Discount</summary>{check("10–29% off",off.includes(10),()=>toggle(setOff,10))}{check("30% off or more",off.includes(30),()=>toggle(setOff,30))}</details>
      </aside>
      <section className="sc-results" aria-label="Products"><div className="sc-toolbar"><label className="sc-search"><Search size={17}/><input type="search" aria-label="Search products" placeholder="Search products..." value={search} onChange={e=>updateSearch(e.target.value)}/></label><span className="sc-muted" aria-live="polite">{filtered.length} of {active.length} items</span><select aria-label="Sort products" value={sort} onChange={e=>setSort(e.target.value)}>{Object.entries(sorts).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><div className="sc-view"><button aria-label="Grid view" aria-pressed={view==="grid"} onClick={()=>setView("grid")}><LayoutGrid size={17}/></button><button aria-label="List view" aria-pressed={view==="list"} onClick={()=>setView("list")}><List size={18}/></button></div></div>
      {chips.length>0&&<div className="sc-chips">{chips.map(([label,remove],i)=><button key={i} onClick={remove}>{label}<X size={13}/></button>)}</div>}
      {productsLoading?<p role="status" className="sc-empty">Loading products…</p>:productsError?<p role="alert" className="sc-empty">{productsError}</p>:filtered.length?<div className={`sc-grid ${view==="list"?"sc-list":""}`}>{filtered.map(p=><CatalogCard key={p.id} product={p} addToCart={addToCart}/>)}</div>:<div className="sc-empty"><PackageSearch size={36}/><h2>No products found</h2><p>Try adjusting your filters.</p><button className="sc-control" onClick={reset}>Clear filters</button></div>}
      </section>
    </div>
  </main>;
}
