
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";
import { inStockFirst } from "../lib/productOrder";
import ProductCard from "./ProductCard";

export default function RelatedProducts({ currentSlug }) {
  const { addToCart } = useCart();
  const { products } = useAdminData();

  // Show only active products.
  // Exclude currently viewed product.
  // Maximum 4 related products.
  const relatedProducts = inStockFirst(products)
    .filter(
      (product) =>
        product.isActive === true &&
        product.slug !== currentSlug
    )
    .slice(0, 4);

  // HIDE SECTION IF NO RELATED PRODUCTS
  if (relatedProducts.length === 0) {
    return null;
  }

  return (
    <section className="mt-8 px-4 sm:mt-12 sm:px-0">

      {/* SECTION HEADER */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">

        <div>
          <h2 className="text-2xl font-bold text-foreground sm:text-3xl">
            You may also like
          </h2>

          <p className="mt-2 text-sm text-muted">
            More products picked for you.
          </p>
        </div>

        {/* VIEW ALL PRODUCTS */}
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-sm font-bold text-brand transition hover:gap-3"
        >
          View All Products
          <ArrowRight size={17} />
        </Link>

      </div>

      {/* RELATED PRODUCTS GRID */}
      <div className="si-product-grid">

        {relatedProducts.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            onAddToCart={addToCart}
          />
        ))}

      </div>
    </section>
  );
}
