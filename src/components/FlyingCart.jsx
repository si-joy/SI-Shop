import { optimizeImage } from "../lib/image";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function FlyingCart() {
  const [flight, setFlight] = useState(null);

  useEffect(() => {
    let timer;

    const handleFly = (event) => {
      clearTimeout(timer);

      const { image, startRect, endRect } = event.detail;

      if (!image || !startRect || !endRect || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      setFlight({
        image,
        startX: startRect.left + startRect.width / 2,
        startY: startRect.top + startRect.height / 2,
        endX: endRect.left + endRect.width / 2,
        endY: endRect.top + endRect.height / 2,
        key: Date.now(),
      });

      timer = setTimeout(() => {
        setFlight(null);
        window.dispatchEvent(new Event("si-shop:flight-complete"));
      }, 500);
    };

    window.addEventListener("si-shop:fly-to-cart", handleFly);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("si-shop:fly-to-cart", handleFly);
    };
  }, []);

  if (!flight) return null;

  const deltaX = flight.endX - flight.startX;
  const deltaY = flight.endY - flight.startY;

  return createPortal(
    <div
      key={flight.key}
      className="pointer-events-none fixed z-[200] h-20 w-20 overflow-hidden rounded-xl border-2 border-white bg-surface shadow-2xl"
      style={{
        left: flight.startX - 40,
        top: flight.startY - 40,
       animation: "si-shop-fly 500ms linear forwards",
        "--fly-x": `${deltaX}px`,
        "--fly-y": `${deltaY}px`,
      }}
    >
      <img
        src={optimizeImage(flight.image, 120)}
        alt=""
        className="h-full w-full object-cover"
      />
    </div>,
    document.body
  );
}
