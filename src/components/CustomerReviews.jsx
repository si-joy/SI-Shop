
import { useEffect, useRef } from "react";
import {
  Star,
  Quote,
  ChevronLeft,
  ChevronRight,
  MessageCircleHeart,
} from "lucide-react";

// Demo reviews for design preview.
// Replace with genuine customer reviews before launch.
const reviews = [
  {
    id: 1,
    name: "Ayesha Rahman",
    location: "Dhaka",
    rating: 5,
    product: "Rose Diamond Lamp",
    text: "ল্যাম্পটা অনেক সুন্দর! রাতে ঘরের পরিবেশটাই বদলে যায়।",
    gradient: "from-[#122C73] via-[#2459CE] to-[#5A8BFF]",
  },
  {
    id: 2,
    name: "Tanvir Ahmed",
    location: "Chattogram",
    rating: 5,
    product: "Dynamic Water Ripple Light",
    text: "লাইটের কালার আর ইফেক্টগুলো সত্যিই দারুণ!",
    gradient: "from-[#102A43] via-[#176B82] to-[#32A6B7]",
  },
  {
    id: 3,
    name: "Nusrat Jahan",
    location: "Sylhet",
    rating: 5,
    product: "Rose Diamond Lamp",
    text: "বেডরুমের জন্য একদম পারফেক্ট। দেখতে খুব সুন্দর।",
    gradient: "from-[#33215F] via-[#6543A3] to-[#A17AE1]",
  },
  {
    id: 4,
    name: "Sabbir Hossain",
    location: "Rajshahi",
    rating: 4,
    product: "Red Light Scalp Massager",
    text: "ব্যবহার করা সহজ, মাথায় ম্যাসাজ করতেও আরাম লাগে।",
    gradient: "from-[#123D49] via-[#176D70] to-[#46A69C]",
  },
  {
    id: 5,
    name: "Farhana Akter",
    location: "Khulna",
    rating: 5,
    product: "Dynamic Water Ripple Light",
    text: "রাতে লাইটটা জ্বালালে পুরো রুম অনেক সুন্দর লাগে!",
    gradient: "from-[#55245E] via-[#9A3D80] to-[#D36C9B]",
  },
  {
    id: 6,
    name: "Mehedi Hasan",
    location: "Cumilla",
    rating: 5,
    product: "Rose Diamond Lamp",
    text: "ডিজাইনটা বেশ সুন্দর। রুম সাজানোর জন্য ভালো।",
    gradient: "from-[#173A62] via-[#286BA1] to-[#61A9D8]",
  },
  {
    id: 7,
    name: "Jannatul Ferdous",
    location: "Dhaka",
    rating: 5,
    product: "Red Light Scalp Massager",
    text: "প্রতিদিন ব্যবহার করা যায়। ছোট আর বেশ সুবিধাজনক।",
    gradient: "from-[#29265F] via-[#4A55A5] to-[#758BDD]",
  },
  {
    id: 8,
    name: "Rafiul Islam",
    location: "Barishal",
    rating: 5,
    product: "Dynamic Water Ripple Light",
    text: "ঘরের লাইটিংটা এখন অনেক সুন্দর লাগে।",
    gradient: "from-[#134E5E] via-[#207E8B] to-[#57B8BA]",
  },
  {
    id: 9,
    name: "Sumaiya Akter",
    location: "Rangpur",
    rating: 5,
    product: "Rose Diamond Lamp",
    text: "কালারগুলো খুব সুন্দর। উপহার দেওয়ার জন্যও ভালো।",
    gradient: "from-[#66315E] via-[#AD5289] to-[#E88FAD]",
  },
  {
    id: 10,
    name: "Imran Hossain",
    location: "Mymensingh",
    rating: 4,
    product: "Red Light Scalp Massager",
    text: "হাতে ধরে ব্যবহার করতে সুবিধা হয়।",
    gradient: "from-[#26386C] via-[#4268B7] to-[#78A5ED]",
  },
  {
    id: 11,
    name: "Mim Sultana",
    location: "Gazipur",
    rating: 5,
    product: "Rose Diamond Lamp",
    text: "সাইজটা সুন্দর, টেবিলে রাখলে বেশ ভালো দেখায়।",
    gradient: "from-[#58346F] via-[#9B5BAA] to-[#D495D5]",
  },
  {
    id: 12,
    name: "Shakib Ahmed",
    location: "Narayanganj",
    rating: 5,
    product: "Dynamic Water Ripple Light",
    text: "লাইটের ইফেক্টটা অসাধারণ। খুব ভালো লেগেছে।",
    gradient: "from-[#17445A] via-[#267E9E] to-[#59B3D0]",
  },
];

// Three copies keep the slider continuous in both directions.
const loopedReviews = [...reviews, ...reviews, ...reviews];

const ANIMATION_DURATION = 750;

const easeInOutCubic = (progress) => {
  return progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2;
};

function ReviewCard({ review, copyIndex }) {
  return (
    <article
      data-review-card
      aria-hidden={copyIndex !== 1}
      className={`group relative flex h-[285px] w-[190px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br ${review.gradient} p-4 text-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:h-[300px] sm:w-[220px] sm:p-5 lg:w-[230px]`}
    >
      {/* DECORATIVE SHAPES */}
      <div className="pointer-events-none absolute -right-20 -top-16 h-48 w-48 rounded-full border-[28px] border-white/10" />

      <div className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-white/10 blur-lg" />

      <div className="pointer-events-none absolute right-4 top-20 h-14 w-14 rotate-12 rounded-2xl border border-white/15" />

      {/* TOP */}
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/90">
            SI SHOP
          </span>

          <Quote size={23} className="text-white/40" />
        </div>

        {/* STAR RATING */}
        <div className="mt-4 flex gap-0.5 text-amber-300">
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              size={14}
              fill={star <= review.rating ? "currentColor" : "none"}
              className={
                star <= review.rating
                  ? "text-amber-300"
                  : "text-white/50"
              }
            />
          ))}
        </div>
      </div>

      {/* REVIEW TEXT — BANGLA ONLY */}
      <div className="relative z-10 my-3 flex flex-1 items-center">
        <p
          lang="bn"
          className="text-[15px] font-bold leading-relaxed text-white sm:text-[16px]"
        >
          “{review.text}”
        </p>
      </div>

      {/* BOTTOM */}
      <div className="relative z-10 border-t border-white/25 pt-3">
        <p className="line-clamp-2 text-[10px] font-medium leading-4 text-white/80">
          {review.product}
        </p>

        <div className="mt-2.5 flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/20 text-xs font-extrabold backdrop-blur-sm">
            {review.name.charAt(0)}
          </div>

          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold">
              {review.name}
            </p>

            <p className="mt-0.5 text-[10px] text-white/75">
              {review.location}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function CustomerReviews() {
  const sliderRef = useRef(null);
  const animationRef = useRef(null);
  const scrollEndTimerRef = useRef(null);

  const getMeasurements = () => {
    const slider = sliderRef.current;
    if (!slider) return null;

    const firstCard = slider.querySelector("[data-review-card]");
    if (!firstCard) return null;

    const gap = parseFloat(
      window.getComputedStyle(slider).columnGap
    ) || 16;

    const step = firstCard.getBoundingClientRect().width + gap;
    const singleSetWidth = step * reviews.length;

    return {
      slider,
      step,
      singleSetWidth,
    };
  };

  // Move invisibly to the matching card in the middle copy.
  const normalizeScroll = () => {
    const measurements = getMeasurements();
    if (!measurements) return;

    const { slider, singleSetWidth } = measurements;
    const position = slider.scrollLeft;

    let nextPosition = position;

    if (position < singleSetWidth * 0.5) {
      nextPosition = position + singleSetWidth;
    } else if (position > singleSetWidth * 1.5) {
      nextPosition = position - singleSetWidth;
    }

    if (nextPosition !== position) {
      const oldSnapType = slider.style.scrollSnapType;
      slider.style.scrollSnapType = "none";

      slider.scrollLeft = nextPosition;

      requestAnimationFrame(() => {
        slider.style.scrollSnapType = oldSnapType;
      });
    }
  };

  // Initialize at the middle copy.
  useEffect(() => {
    const measurements = getMeasurements();

    if (measurements) {
      const { slider, singleSetWidth } = measurements;

      slider.style.scrollSnapType = "none";
      slider.scrollLeft = singleSetWidth;

      requestAnimationFrame(() => {
        slider.style.scrollSnapType = "";
      });
    }

    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current);
      }

      if (scrollEndTimerRef.current !== null) {
        clearTimeout(scrollEndTimerRef.current);
      }
    };
  }, []);

  // Handle manual swipe and keep the infinite loop aligned.
  const handleScroll = () => {
    if (scrollEndTimerRef.current !== null) {
      clearTimeout(scrollEndTimerRef.current);
    }

    scrollEndTimerRef.current = setTimeout(() => {
      if (animationRef.current === null) {
        normalizeScroll();
      }
    }, 180);
  };

  // Premium eased animation for the navigation arrows.
  const slide = (direction) => {
    const measurements = getMeasurements();
    if (!measurements) return;

    const { slider, step } = measurements;

    // Stop a previous animation before starting another.
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }

    if (scrollEndTimerRef.current !== null) {
      clearTimeout(scrollEndTimerRef.current);
    }

    const startPosition = slider.scrollLeft;
    const targetPosition = startPosition + step * direction;
    const startTime = performance.now();

    const previousSnapType = slider.style.scrollSnapType;
    slider.style.scrollSnapType = "none";

    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;

      const progress = Math.min(
        elapsed / ANIMATION_DURATION,
        1
      );

      const easedProgress = easeInOutCubic(progress);

      slider.scrollLeft =
        startPosition +
        (targetPosition - startPosition) * easedProgress;

      if (progress < 1) {
        animationRef.current =
          requestAnimationFrame(animate);
      } else {
        animationRef.current = null;

        slider.style.scrollSnapType = previousSnapType;

        // Recenter after the animation has finished.
        normalizeScroll();
      }
    };

    animationRef.current = requestAnimationFrame(animate);
  };

  return (
    <section className="overflow-hidden bg-slate-50 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">

        {/* SECTION HEADER */}
        <div className="mb-8 flex items-end justify-between gap-4 sm:mb-10">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-indigo-600 sm:text-xs">
              <MessageCircleHeart size={15} />
              CUSTOMER STORIES
            </span>

            <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Loved by Our{" "}
              <span className="text-indigo-600">
                Customers
              </span>
            </h2>

            <p className="mt-2 max-w-lg text-xs leading-6 text-slate-500 sm:text-sm">
              Discover what our customers are saying.
            </p>
          </div>

          {/* NAVIGATION */}
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => slide(-1)}
              aria-label="Previous reviews"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-indigo-600 hover:text-indigo-600 sm:h-12 sm:w-12"
            >
              <ChevronLeft size={21} />
            </button>

            <button
              type="button"
              onClick={() => slide(1)}
              aria-label="Next reviews"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-700 sm:h-12 sm:w-12"
            >
              <ChevronRight size={21} />
            </button>
          </div>
        </div>

        {/* SMOOTH INFINITE REVIEW SLIDER */}
        <div
          ref={sliderRef}
          onScroll={handleScroll}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {loopedReviews.map((review, index) => (
            <ReviewCard
              key={`${review.id}-${index}`}
              review={review}
              copyIndex={Math.floor(index / reviews.length)}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
