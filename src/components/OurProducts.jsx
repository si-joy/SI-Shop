
import { Link } from "react-router-dom";

import ProductCard from "./ProductCard";
import SectionHeading from "./SectionHeading";
import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";
import { inStockFirst } from "../lib/productOrder";

export default function OurProducts() {
  const { addToCart } = useCart();
  const { products } = useAdminData();

  // Only active, non-featured products.
  // Show a maximum of 6 products on the homepage.
  const regularProducts = inStockFirst(products)
    .filter(
      (product) =>
        product.isActive === true &&
        product.isFeatured !== true
    )
    .slice(0, 8);

  return (
    <section id="our-products" className="si-product-section si-section-alt px-4 py-12 sm:px-6 md:py-16">
      <div className="mx-auto max-w-7xl">
        <SectionHeading
          title="Explore more"
          subtitle="Smart gadgets that make everyday tasks easier."
          linkTo="/shop"
        />

        {regularProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {regularProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <p className="text-lg font-semibold text-ink">New products are coming soon</p>
            <p className="mt-2 text-sm text-slate-500">Check back for new additions.</p>
          </div>
        )}

        <div className="mt-9 flex justify-center">
          <Link
            to="/shop"
            className="inline-flex items-center justify-center rounded-xl bg-night px-7 py-3 text-sm font-semibold text-white transition hover:bg-night-soft"
          >
            View all products
          </Link>
        </div>
      </div>
    </section>
  );
}
