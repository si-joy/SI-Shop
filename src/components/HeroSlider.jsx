import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowRight, ChevronLeft, ChevronRight, Truck, Wallet, PhoneCall, Package } from "lucide-react";
const slides = [
  { eyebrow: "THE EVERYDAY EDIT / 01", title: "Make everyday feel extraordinary.", text: "Discover thoughtfully selected lighting and clever gadgets for the spaces you love.", image: "/products/rose-diamond-lamp.jpg", label: "Ambient lighting", tint: "#d7c8fd" },
  { eyebrow: "THE EVERYDAY EDIT / 02", title: "A little light goes a long way.", text: "Set the mood with eye-catching lighting and refresh your favorite corner.", image: "/products/dynamic-water-ripple-light.jpg", label: "Mood lights", tint: "#b7d7e8" },
  { eyebrow: "THE EVERYDAY EDIT / 03", title: "Small upgrades. Big difference.", text: "Explore practical finds designed to make everyday routines a little easier.", image: "/products/red-light-scalp-massager.png.png", label: "Smart everyday finds", tint: "#f0cec1" },
];
const benefits = [{icon: Wallet,title:"Cash on delivery",text:"Pay when you receive"},{icon:Truck,title:"Nationwide delivery",text:"Across Bangladesh"},{icon:PhoneCall,title:"Order confirmation",text:"Before dispatch"},{icon:Package,title:"Shop with ease",text:"Browse our collection"}];
export default function HeroSlider() {
 const [current,setCurrent]=useState(0); const [paused,setPaused]=useState(false); const [touchX,setTouchX]=useState(null);
 useEffect(()=>{ if(paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; const timer=setInterval(()=>setCurrent(v=>(v+1)%slides.length),6500); return ()=>clearInterval(timer); },[paused]);
 const move = delta=>setCurrent(v=>(v+delta+slides.length)%slides.length); const slide=slides[current];
 return <section className="si-home-wrap mx-auto max-w-7xl px-3 sm:px-6">
   <div className="si-hero" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setPaused(false)}} onTouchStart={e=>setTouchX(e.touches[0].clientX)} onTouchEnd={e=>{if(touchX!==null){const diff=e.changedTouches[0].clientX-touchX;if(Math.abs(diff)>45)move(diff<0?1:-1);setTouchX(null)}}} aria-roledescription="carousel" aria-label="Featured collections">
    <div className="si-hero-copy" key={slide.eyebrow}><span className="si-kicker"><span/> {slide.eyebrow}</span><h1>{slide.title}</h1><p>{slide.text}</p><div className="si-hero-actions"><Link to="/shop" className="si-hero-primary">Explore the shop <ArrowUpRight size={19}/></Link><Link to="/about" className="si-hero-secondary">Our story <ArrowRight size={16}/></Link></div><div className="si-slider-controls"><button type="button" aria-label="Previous slide" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>{slides.map((s,i)=><button type="button" className={`si-slide-dot ${i===current?'is-current':''}`} key={s.eyebrow} aria-label={`Go to slide ${i+1}`} aria-current={i===current?'true':undefined} onClick={()=>setCurrent(i)}/>)}<button type="button" aria-label="Next slide" onClick={()=>move(1)}><ChevronRight size={18}/></button><button type="button" className="si-pause" onClick={()=>setPaused(v=>!v)}>{paused?'Play':'Pause'}</button></div></div>
    <div className="si-hero-art" style={{'--hero-tint':slide.tint}}><div className="si-hero-orbit"/><img key={slide.image} src={slide.image} alt={slide.label} fetchPriority="high"/><span className="si-hero-label"><span>CURATED BY SI SHOP</span><strong>{slide.label}</strong></span><span className="si-hero-index">0{current+1} / 03</span></div>
   </div>
   <ul className="si-benefits">{benefits.map(({icon:Icon,title,text})=><li key={title}><span className="si-benefit-icon"><Icon size={21}/></span><span><strong>{title}</strong><small>{text}</small></span></li>)}</ul>
 </section>;
}
