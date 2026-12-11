import { ShoppingCart, ClipboardList, PhoneCall } from "lucide-react";

// HOW TO ORDER — a real 3-step sequence, so the steps are numbered
const steps = [
  {
    icon: ShoppingCart,
    title: "Add products to your cart",
    text: "You can order several products together.",
  },
  {
    icon: ClipboardList,
    title: "Enter your name, phone and address",
    text: "No account or advance payment needed.",
  },
  {
    icon: PhoneCall,
    title: "Confirm on our call",
    text: "We call to confirm before shipping. Pay when you receive it.",
  },
];

export default function WhyChooseUs() {
  return (
    <section className="bg-white px-4 py-12 sm:px-6 md:py-16">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-2xl font-bold text-ink sm:text-[32px] sm:leading-tight">
          How to order
        </h2>

        <ol className="mt-7 grid gap-4 sm:mt-9 md:grid-cols-3 md:gap-6">
          {steps.map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="flex gap-4 rounded-2xl bg-mist p-5 sm:p-6">
              <span className="si-shop-price flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-night text-base font-semibold text-glow">
                {index + 1}
              </span>
              <div>
                <h3 className="flex items-center gap-2 text-base font-semibold text-ink sm:text-lg">
                  {title}
                  <Icon size={17} className="hidden text-slate-400 sm:inline" aria-hidden="true" />
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-500">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
