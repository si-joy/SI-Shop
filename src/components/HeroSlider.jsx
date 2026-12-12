import { useEffect, useState } from "react";
import ButtonLink from "./ButtonLink";
import { ArrowUpRight, ArrowRight, ChevronLeft, ChevronRight, Truck, Wallet, PhoneCall, Package } from "lucide-react";
const slides = [
  { eyebrow: "Lighting", title: "Make everyday feel extraordinary.", text: "Discover thoughtfully selected lighting and clever gadgets for the spaces you love.", image: "/products/rose-diamond-lamp.jpg", label: "Ambient lighting", tint: "#d7c8fd" },
  { eyebrow: "Mood lighting", title: "A little light goes a long way.", text: "Set the mood with eye-catching lighting and refresh your favorite corner.", image: "/products/dynamic-water-ripple-light.jpg", label: "Mood lights", tint: "#b7d7e8" },
  { eyebrow: "Everyday gadgets", title: "Small upgrades. Big difference.", text: "Explore practical finds designed to make everyday routines a little easier.", image: "/products/red-light-scalp-massager.png.png", label: "Smart everyday finds", tint: "#f0cec1" },
];
const benefits = [{icon: Wallet,title:"Cash on delivery",text:"Pay when you receive"},{icon:Truck,title:"Nationwide delivery",text:"Across Bangladesh"},{icon:PhoneCall,title:"Order confirmation",text:"Before dispatch"},{icon:Package,title:"Shop with ease",text:"Browse our collection"}];
export default function HeroSlider() {
 const [current,setCurrent]=useState(0); const [paused,setPaused]=useState(false); const [touchX,setTouchX]=useState(null); const [hovered,setHovered]=useState(false); const [focused,setFocused]=useState(false);
 useEffect(()=>{ if(paused || hovered || focused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; const timer=setInterval(()=>setCurrent(v=>(v+1)%slides.length),3000); return ()=>clearInterval(timer); },[paused, hovered, focused]);
 const move = delta=>setCurrent(v=>(v+delta+slides.length)%slides.length); const slide=slides[current];
 return <section className="si-home-wrap si-container px-3 sm:px-6">
   <div className="si-hero" onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocus={()=>setFocused(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false)}} onTouchStart={e=>setTouchX(e.touches[0].clientX)} onTouchEnd={e=>{if(touchX!==null){const diff=e.changedTouches[0].clientX-touchX;if(Math.abs(diff)>45)move(diff<0?1:-1);setTouchX(null)}}} aria-roledescription="carousel" aria-label="Featured collections">
    <div className="si-hero-copy"><span key={slide.eyebrow} className="si-kicker si-slide-copy"><span/> {slide.eyebrow}</span><h1 key={slide.title} className="si-slide-copy">{slide.title}</h1><p key={slide.text} className="si-slide-copy">{slide.text}</p><div className="si-hero-actions"><ButtonLink to="/shop">Explore the shop <ArrowUpRight size={19}/></ButtonLink><ButtonLink to="/about" variant="secondary">Our story <ArrowRight size={16}/></ButtonLink></div><div className="si-slider-controls"><button type="button" aria-label="Previous slide" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>{slides.map((s,i)=><button type="button" className={`si-slide-dot ${i===current?'is-current':''}`} key={s.eyebrow} aria-label={`Go to slide ${i+1}`} aria-current={i===current?'true':undefined} onClick={()=>setCurrent(i)}/>)}<button type="button" aria-label="Next slide" onClick={()=>move(1)}><ChevronRight size={18}/></button><button type="button" className="si-pause" onClick={()=>setPaused(v=>!v)}>{paused?'Play':'Pause'}</button></div></div>
    <div className="si-hero-art" style={{'--hero-tint':slide.tint}}>{slides.map((item, index) => (
      <img key={item.image} className="si-slide-image" data-active={current === index}
        src={item.image} alt={current === index ? item.label : ""}
        fetchPriority={index === 0 ? "high" : "auto"} />
    ))}<span className="si-hero-label"><strong>{slide.label}</strong></span></div>
   </div>
   <ul className="si-benefits">{benefits.map(({icon:Icon,title,text})=><li key={title}><span className="si-benefit-icon"><Icon size={21}/></span><span><strong>{title}</strong><small>{text}</small></span></li>)}</ul>
 </section>;
}
