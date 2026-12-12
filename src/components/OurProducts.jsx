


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

  if (!regularProducts.length) return null;

  return (
    <section id="our-products" className="si-product-section si-section-alt si-collection">
      <div className="si-container">
        <SectionHeading
          title="Explore more"
          subtitle="Smart gadgets that make everyday tasks easier."
          linkTo="/shop"
        />


          <div className="si-product-grid">
            {regularProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={addToCart}
              />
            ))}
          </div>

      </div>
    </section>
  );
}
