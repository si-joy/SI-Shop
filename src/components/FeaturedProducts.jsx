
import { useCart } from "../context/CartContext";
import { useAdminData } from "../context/AdminDataContext";
import ProductCard from "./ProductCard";
import SectionHeading from "./SectionHeading";
import { inStockFirst } from "../lib/productOrder";

export default function FeaturedProducts() {
  const { addToCart } = useCart();
  const { products } = useAdminData();

  // Only active featured products
  const featuredProducts = inStockFirst(
    products.filter(
      (product) =>
        product.isActive === true &&
        product.isFeatured === true
    )
  );

  // ADD TO CART
  const handleAddToCart = (product) => {
    addToCart(product);
  };

  if (featuredProducts.length === 0) return null;

  return (
    <section id="products" className="si-product-section si-collection">
      <div className="si-container">
        <SectionHeading
          title="Featured finds"
          subtitle="A closer look at our featured collection."
          linkTo="/shop"
        />

        <div className="si-product-grid">
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={handleAddToCart}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
