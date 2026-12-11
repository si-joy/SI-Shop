import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

// LEFT-ALIGNED SECTION TITLE WITH OPTIONAL "SEE ALL" LINK
export default function SectionHeading({ title, subtitle, linkTo, linkLabel = "View all", tone = "dark" }) {
  const light = tone === "light";

  return (
    <div className="si-section-heading mb-7 flex items-end justify-between gap-4 sm:mb-9">
      <div>
        <span className="si-kicker"><span/> THE COLLECTION</span>
        <h2 className={`text-2xl font-bold sm:text-[32px] sm:leading-tight ${light ? "text-white" : "text-ink"}`}>
          {title}
        </h2>
        {subtitle && (
          <p className={`mt-2 max-w-xl text-sm sm:text-base ${light ? "text-white/70" : "text-slate-500"}`}>
            {subtitle}
          </p>
        )}
      </div>

      {linkTo && (
        <Link
          to={linkTo}
          className={`inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold ${
            light ? "text-indigo-300 hover:text-white" : "text-glow hover:text-indigo-700"
          }`}
        >
          {linkLabel}
          <ChevronRight size={17} />
        </Link>
      )}
    </div>
  );
}
