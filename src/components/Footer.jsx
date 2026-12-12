import { Link } from "react-router-dom";
import { Mail, MapPin, MessageCircle, Phone, ArrowUpRight } from "lucide-react";
import Logo from "./Logo";
import { store, whatsappUrl } from "../lib/storeConfig";
function SocialIcons() {
  const icons = [
    ["Facebook", <path d="M14 22v-9h3l.5-3H14V8c0-1 .4-2 2-2h2V3.2L15.5 3C12 3 10 5 10 8v2H7v3h3v9z" />],
    ["Instagram", <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.5" cy="6.5" r="1" /></>],
    ["YouTube", <path fillRule="evenodd" d="M22 8q-.3-3-3-3.3a60 60 0 0 0-14 0Q2.3 5 2 8a30 30 0 0 0 0 8q.3 3 3 3.3a60 60 0 0 0 14 0q2.7-.3 3-3.3a30 30 0 0 0 0-8ZM10 8.5v7l6-3.5z" />],
  ];
  return (
    <div className="flex gap-2">
      {icons.map(([name, glyph]) => (
        <span key={name} role="img" aria-label={name} title={name}
          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:bg-action">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">{glyph}</svg>
        </span>
      ))}
    </div>
  );
}
export default function Footer(){return <footer id="contact" className="si-footer"><div className="si-container px-5 py-12 sm:px-6 sm:py-16"><div className="si-footer-grid"><div><Link to="/" aria-label="SI Shop home"><Logo tone="light" size="lg"/></Link><h2 className="mt-6 max-w-sm text-2xl font-bold text-white">Discover more.<br/>Shop smarter.</h2><p className="mt-3 max-w-xs text-sm leading-7 text-white/60">Thoughtfully selected lighting and gadgets for everyday living.</p></div><nav aria-label="Shop"><h3>Explore</h3><Link to="/">Home</Link><Link to="/shop">All products</Link><Link to="/about">About SI Shop</Link></nav><nav aria-label="Account"><h3>Your shopping</h3><Link to="/account">My account & orders</Link><Link to="/checkout">Checkout</Link><span>Cash on delivery</span></nav><div className="si-footer-contact"><h3>Get in touch</h3>{store.phone&&<a href={`tel:${store.phone}`}><Phone size={17}/>{store.phone}</a>}{store.email&&<a href={`mailto:${store.email}`}><Mail size={17}/>{store.email}</a>}{store.address&&<a href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(store.address)} target="_blank" rel="noreferrer"><MapPin size={17}/>{store.address}</a>}{whatsappUrl&&<a href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={17}/>WhatsApp</a>}{store.facebook&&<a href={store.facebook} target="_blank" rel="noreferrer">Facebook <ArrowUpRight size={15}/></a>}</div></div><div className="si-footer-bottom"><span>© {new Date().getFullYear()} SI Shop. All rights reserved.</span><SocialIcons /></div></div></footer>}
