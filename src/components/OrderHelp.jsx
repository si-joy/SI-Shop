import ButtonLink from "./ButtonLink";
import { MessageCircle, PhoneCall } from "lucide-react";

import { shopPhone as phone } from "../../shared/shop-contact";

export default function OrderHelp() {
  return (
    <section className="si-container py-12">
      <div className="relative isolate overflow-hidden rounded-[22px] border border-line bg-slate-900 text-center">
        <picture className="absolute inset-0 -z-20">
          <source media="(max-width: 639px)" srcSet="/order-by-phone-mobile.jpg" />
          <img src="/order-by-phone.jpg" alt="" loading="lazy" className="size-full object-cover object-top sm:object-center" />
        </picture>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-slate-950/35 via-slate-950/65 to-slate-950/85 sm:bg-none sm:bg-slate-950/25" />
        <div className="flex flex-col items-center gap-5 px-5 py-16 sm:gap-6 sm:px-7 sm:py-12 lg:px-16 lg:py-20">
        <div>
          <h2 className="text-balance text-[2rem] leading-tight font-semibold tracking-tight text-white sm:text-[clamp(2rem,3.4vw,2.875rem)]">
            Prefer to order by phone?
          </h2>
          <p className="mx-auto mt-3 max-w-[520px] text-sm leading-relaxed text-slate-200">
            Call or message us on WhatsApp with the product name and your address. We will place the order for you and confirm it on the call.
          </p>
        </div>
        <div className="grid w-full max-w-xs gap-2.5 [&>a]:min-h-11 sm:flex sm:w-auto sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-3">
          <ButtonLink href={`tel:${phone}`}>
            <PhoneCall size={16} aria-hidden="true" /> Call {phone}
          </ButtonLink>
          <ButtonLink href={`https://wa.me/${phone.slice(1)}`} target="_blank" rel="noreferrer" variant="secondary" className="bg-slate-900/60 [--hero-text:white] [--soft-accent:#1e293b] [--border-color:#ffffff80]">
            <MessageCircle size={16} aria-hidden="true" /> Message on WhatsApp
          </ButtonLink>
        </div>
        </div>
      </div>
    </section>
  );
}
