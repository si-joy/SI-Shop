
import { FileText, CheckCircle2 } from "lucide-react";

export default function ProductRichContent({ description }) {
  return (
    <section className="mt-10 overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_10px_40px_rgba(15,23,42,0.04)]">

      {/* HEADER */}
      <div className="border-b border-line bg-subtle px-5 py-6 sm:px-8">
        <div className="flex items-center gap-4">

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-action text-white shadow-lg shadow-indigo-600/20">
            <FileText size={23} />
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand">
              PRODUCT INFORMATION
            </span>

            <h2 className="mt-1 text-xl font-extrabold text-foreground sm:text-2xl">
              Product Description
            </h2>
          </div>
        </div>
      </div>

      {/* CONTENT */}
      <div className="px-5 py-7 sm:px-8 sm:py-9">
        {description || (
          <div className="space-y-5 text-sm leading-8 text-secondary sm:text-base">
            <h3 className="text-lg font-bold text-foreground">
              Discover More About This Product
            </h3>

            <p>
              Explore the features, benefits and details of this
              product. Everything you need to know will be
              presented here.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                "Modern and practical design",
                "Easy and convenient to use",
                "Designed for everyday comfort",
                "Thoughtfully selected product",
              ].map((feature) => (
                <div
                  key={feature}
                  className="flex items-center gap-3 rounded-xl border border-line bg-background px-4 py-3"
                >
                  <CheckCircle2
                    size={18}
                    className="shrink-0 text-brand"
                  />

                  <span className="text-sm font-medium text-secondary">
                    {feature}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

    </section>
  );
}
