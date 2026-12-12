import { optimizeImage } from "../lib/image";

import { useEffect, useRef, useState } from "react";

import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  ArrowLeft,
  ImagePlus,
  Save,
  Trash2,
} from "lucide-react";

import { useAdminData } from "../context/AdminDataContext";
import RichTextEditor from "../components/RichTextEditor";

// GENERATE URL SLUG
const slugify = (value) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

// CLEAN A SLUG TYPED BY HAND: keeps repeated dashes (e.g. "16-color---rechargeable")
const cleanSlug = (value) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");

// DEFAULT PRODUCT DATA
const emptyProduct = {
  name: "",
  category: "",
  slug: "",
  price: "",
  regularPrice: "",
  stock: "0",
  costPrice: "",
  lowStockThreshold: "5",
  shortDescription: "",
  description: "",
  image: "",
  images: [],
  isActive: true,
  isFeatured: false,
  isBestSeller: false,
};

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

import { API_URL } from "../lib/api";

// COMPRESS IMAGE BEFORE UPLOAD
function readImage(file) {
  return new Promise((resolve, reject) => {
    const supportedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!supportedTypes.includes(file.type)) {
      reject(
        new Error("Please select a JPG, PNG or WebP image.")
      );
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      reject(
        new Error("Please select an image smaller than 15 MB.")
      );
      return;
    }

    const image = new Image();
    const imageUrl = URL.createObjectURL(file);

    image.onload = () => {
      try {
        const maxDimension = 1600;

        const ratio = Math.min(
          1,
          maxDimension / Math.max(image.width, image.height)
        );

        const width = Math.max(
          1,
          Math.round(image.width * ratio)
        );

        const height = Math.max(
          1,
          Math.round(image.height * ratio)
        );

        const canvas = document.createElement("canvas");

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");

        if (!context) {
          throw new Error("Unable to process this image.");
        }

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);

        context.drawImage(
          image,
          0,
          0,
          width,
          height
        );

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Image compression failed."));
              return;
            }

            const compressedFile = new File(
              [blob],
              `${file.name.replace(/\.[^.]+$/, "")}.jpg`,
              { type: "image/jpeg" }
            );

            resolve(compressedFile);
          },
          "image/jpeg",
          0.82
        );
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(imageUrl);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);

      reject(
        new Error("Could not load the selected image.")
      );
    };

    image.src = imageUrl;
  });
}

// REQUEST SIGNED UPLOAD AND SEND IMAGE TO CLOUDINARY
async function uploadToCloudinary(file, onProgress = () => {}) {
  const signatureResponse = await fetch(
    `${API_URL}/api/admin/cloudinary-signature`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    }
  );

  const signatureData = await signatureResponse
    .json()
    .catch(() => null);

  if (!signatureResponse.ok || !signatureData?.success) {
    throw new Error(
      signatureData?.message ||
        `Could not prepare secure image upload (${signatureResponse.status}).`
    );
  }

  const {
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature,
  } = signatureData;

  const formData = new FormData();

  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("signature", signature);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(
          Math.round((event.loaded / event.total) * 100)
        );
      }
    };

    xhr.onload = () => {
      let result = null;

      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        // Invalid response
      }

      if (
        xhr.status >= 200 &&
        xhr.status < 300 &&
        result?.secure_url
      ) {
        resolve(result.secure_url);
      } else {
        reject(
          new Error(
            result?.error?.message ||
              `Cloudinary upload failed (${xhr.status}).`
          )
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new Error("Network error while uploading image to Cloudinary.")
      );
    };

    xhr.send(formData);
  });
}

export default function ProductForm() {
  const { id } = useParams();
  const navigate = useNavigate();

  const {
    products,
    addProduct,
    updateProduct,
    productsLoading,
    productsError,
  } = useAdminData();

  // FIND EXISTING PRODUCT
  const existing = id
    ? products.find(
        (product) =>
          String(product.id) === String(id)
      )
    : null;

  // FORM STATE
  const [form, setForm] = useState(() =>
    existing
      ? {
          ...emptyProduct,
          ...existing,
          images: Array.isArray(existing.images)
            ? existing.images
            : [],
        }
      : { ...emptyProduct }
  );

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [descriptionUploading, setDescriptionUploading] = useState(false);
  const descriptionUploadLock = useRef(false);
  const handleDescriptionUploading = (active) => {
    descriptionUploadLock.current = active;
    setDescriptionUploading(active);
  };

  // FILL FORM AFTER NEON LOADS PRODUCT
  useEffect(() => {
    if (!id || !existing) return;

    setForm({
      ...emptyProduct,
      ...existing,
      images: Array.isArray(existing.images)
        ? existing.images
        : [],
    });
  }, [id, existing?.id]);

  // UPDATE FIELD
  const setField = (key, value) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  // UPLOAD PRODUCT IMAGES TO CLOUDINARY
  const uploadImage = async (event, isMain = false) => {
    const files = Array.from(
      event.target.files || []
    );

    if (!files.length || busy || descriptionUploadLock.current) return;

    setBusy(true);
    setError("");
    setUploadProgress(0);

    try {
      if (
        !isMain &&
        form.images.length + files.length > 4
      ) {
        throw new Error(
          "You can upload a maximum of 4 gallery images."
        );
      }

      const uploadedUrls = [];

      // UPLOAD IMAGES ONE BY ONE
      for (
        let index = 0;
        index < files.length;
        index += 1
      ) {
        const compressedFile = await readImage(
          files[index]
        );

        const url = await uploadToCloudinary(
          compressedFile,
          (fileProgress) => {
            const overallProgress = Math.round(
              ((index + fileProgress / 100) /
                files.length) *
                100
            );

            setUploadProgress(overallProgress);
          }
        );

        uploadedUrls.push(url);
      }

      // SAVE MAIN IMAGE URL
      if (isMain) {
        setForm((previous) => ({
          ...previous,
          image: uploadedUrls[0],
        }));
      } else {
        // SAVE GALLERY IMAGE URLS
        setForm((previous) => ({
          ...previous,
          images: [
            ...previous.images,
            ...uploadedUrls,
          ].slice(0, 4),
        }));
      }

      setUploadProgress(100);
    } catch (err) {
      setError(
        err.message || "Image upload failed."
      );
    } finally {
      setBusy(false);
      event.target.value = "";

      window.setTimeout(
        () => setUploadProgress(0),
        800
      );
    }
  };

  // REMOVE GALLERY IMAGE
  const removeGalleryImage = (index) => {
    setForm((previous) => ({
      ...previous,
      images: previous.images.filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));
  };

  // SAVE PRODUCT TO NEON
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (busy || descriptionUploadLock.current) return;

    setError("");

    const name = form.name.trim();
    const slug = form.slug.trim() ? cleanSlug(form.slug) : slugify(name);

    const price = Number(form.price);

    const regularPrice = Number(
      form.regularPrice || form.price
    );

    const stock = Number(form.stock);

    // NAME VALIDATION
    if (!name || !slug) {
      setError(
        "Please enter a product name and a valid English URL slug."
      );
      return;
    }

    // PRICE VALIDATION
    if (
      !Number.isFinite(price) ||
      price <= 0
    ) {
      setError(
        "Selling price must be greater than zero."
      );
      return;
    }

    // REGULAR PRICE VALIDATION
    if (
      !Number.isFinite(regularPrice) ||
      regularPrice < price
    ) {
      setError(
        "Regular price cannot be lower than selling price."
      );
      return;
    }

    // STOCK VALIDATION
    if (
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      setError(
        "Stock must be a non-negative whole number."
      );
      return;
    }

    // MAIN IMAGE VALIDATION
    if (!form.image) {
      setError(
        "Please upload a main product image."
      );
      return;
    }

    // DUPLICATE SLUG VALIDATION
    const duplicate = products.some(
      (product) =>
        product.slug === slug &&
        String(product.id) !== String(id)
    );

    if (duplicate) {
      setError(
        "Another product already uses this URL slug."
      );
      return;
    }

    const payload = {
      ...form,
      name,
      slug,
      price,
      regularPrice,
      stock,
    };

    // WAIT FOR NEON TO CONFIRM SAVE
    setBusy(true);

    try {
      if (id) {
        await updateProduct(id, payload);
      } else {
        await addProduct(payload);
      }

      navigate("/admin/products");
    } catch (err) {
      console.error(
        "Product save failed:",
        err
      );

      setError(
        err.message || "Failed to save product."
      );
    } finally {
      setBusy(false);
    }
  };

  // LOADING EXISTING PRODUCT
  if (id && productsLoading) {
    return (
      <main className="p-10">
        <div className="flex items-center gap-3 text-slate-600">
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-100 border-t-blue-600" />
          Loading product...
        </div>
      </main>
    );
  }

  // PRODUCT NOT FOUND
  if (id && !existing) {
    return (
      <main className="p-10">
        {productsError && (
          <p
            role="alert"
            className="mb-4 text-red-600"
          >
            {productsError}
          </p>
        )}

        <h1 className="text-2xl font-bold">
          Product Not Found
        </h1>

        <Link
          to="/admin/products"
          className="mt-4 inline-block text-indigo-600"
        >
          Back to Products
        </Link>
      </main>
    );
  }

  // AUTOMATIC DISCOUNT
  const discount =
    Number(form.regularPrice) >
      Number(form.price) &&
    Number(form.price) > 0
      ? Math.round(
          (1 -
            Number(form.price) /
              Number(form.regularPrice)) *
            100
        )
      : 0;

  return (
    <main className="px-3 py-3 sm:p-8 lg:p-10">
      <div className="mx-auto max-w-5xl">

        {/* HEADER */}
        <Link
          to="/admin/products"
          className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600"
        >
          <ArrowLeft size={17} />
          Back to Products
        </Link>

        <h1 className="mt-4 text-3xl font-extrabold text-slate-900">
          {id ? "Edit Product" : "Add Product"}
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Add product details, description,
          images, pricing and stock.
        </p>

        {/* FORM */}
        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-6"
        >

          {/* ERROR MESSAGE */}
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"
            >
              {error}
            </div>
          )}

          {/* BASIC INFORMATION */}
          <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-2">

            <h2 className="text-lg font-extrabold text-slate-900 sm:col-span-2">
              Basic Information
            </h2>

            {/* PRODUCT NAME */}
            <label className="block text-sm font-semibold">
              Product Name *

              <input
                required
                maxLength={255}
                value={form.name}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    name: event.target.value,
                    slug: id
                      ? previous.slug
                      : slugify(event.target.value),
                  }))
                }
                className={inputClass}
                placeholder="Product name"
              />
            </label>

            {/* PRODUCT SLUG */}
            <label className="block text-sm font-semibold">
              URL Slug *

              <input
                required
                value={form.slug}
                onChange={(event) =>
                  setField(
                    "slug",
                    event.target.value
                  )
                }
                className={inputClass}
                placeholder="product-name"
              />
            </label>

            <label className="block text-sm font-semibold sm:col-span-2">
              Product category
              <input className={inputClass} list="si-product-categories" maxLength={100}
                value={form.category || ""} onChange={e => setField("category", e.target.value)}
                placeholder="Select an existing category or type a new one" />
              <datalist id="si-product-categories">
                {[...new Set(products.map(p => p.category?.trim()).filter(Boolean))].sort().map(c => <option key={c} value={c} />)}
              </datalist>
              <span className="mt-2 block text-xs text-slate-500">New categories appear in the shop after an active product is saved. Leave blank for Uncategorized.</span>
            </label>
            {/* SHORT DESCRIPTION */}
            <label className="block text-sm font-semibold sm:col-span-2">
              Short Description

              <textarea
                rows={3}
                value={form.shortDescription}
                onChange={(event) =>
                  setField(
                    "shortDescription",
                    event.target.value
                  )
                }
                className={inputClass}
                placeholder="Short product description"
              />
            </label>

            {/* FULL DESCRIPTION */}
            <div className="min-w-0 sm:col-span-2">

              <label className="block text-sm font-bold text-slate-900">
                Full Description
              </label>

              <p className="mb-4 mt-2 text-xs font-normal leading-6 text-slate-500">
                Add headings, bold text, lists and
                images to create a detailed product
                description.
              </p>

              <RichTextEditor
                key={id || "new-product"}
                value={form.description}
                disabled={busy}
                onUploadingChange={handleDescriptionUploading}
                onUploadImage={async (file, onProgress) =>
                  uploadToCloudinary(await readImage(file), onProgress)
                }
                onChange={(html) =>
                  setField("description", html)
                }
              />

            </div>

          </section>

          {/* PRICING */}
          <section className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-3">

            <h2 className="text-lg font-extrabold text-slate-900 sm:col-span-3">
              Pricing & Stock
            </h2>

            {/* SELLING PRICE */}
            <label className="block text-sm font-semibold">
              Selling Price (৳) *

              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={form.price}
                onChange={(event) =>
                  setField(
                    "price",
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            {/* REGULAR PRICE */}
            <label className="block text-sm font-semibold">
              Regular Price (৳)

              <input
                type="number"
                min="0"
                step="0.01"
                value={form.regularPrice}
                onChange={(event) =>
                  setField(
                    "regularPrice",
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            {/* STOCK */}
            <label className="block text-sm font-semibold">
              Stock Quantity *

              <input
                type="number"
                min="0"
                step="1"
                required
                value={form.stock}
                onChange={(event) =>
                  setField(
                    "stock",
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            {/* COST PRICE (private, never shown to customers) */}
            <label className="block text-sm font-semibold">
              Cost Price (৳)

              <input
                type="number"
                min="0"
                step="0.01"
                value={form.costPrice}
                onChange={(event) =>
                  setField(
                    "costPrice",
                    event.target.value
                  )
                }
                placeholder="Your buying price"
                className={inputClass}
              />
            </label>

            {/* LOW STOCK ALERT */}
            <label className="block text-sm font-semibold">
              Low Stock Alert At

              <input
                type="number"
                min="0"
                step="1"
                value={form.lowStockThreshold}
                onChange={(event) =>
                  setField(
                    "lowStockThreshold",
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            {/* DISCOUNT */}
            <p className="text-sm text-slate-500 sm:col-span-3">
              Automatic Discount:{" "}
              <strong className="text-indigo-600">
                {discount}%
              </strong>
            </p>

          </section>

          {/* PRODUCT IMAGES */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

            <div className="mb-6">
              <h2 className="text-lg font-extrabold text-slate-900">
                Product Images
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                Upload your main product image
                and up to 4 gallery images.
                JPG, PNG and WebP supported.
                Images are securely uploaded to Cloudinary.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">

              {/* MAIN IMAGE */}
              <div>
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  Main Product Image *
                </h3>

                <input
                  id="main-product-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy || descriptionUploading}
                  onChange={(event) =>
                    uploadImage(event, true)
                  }
                  className="sr-only"
                />

                {form.image ? (
                  <div className="relative overflow-hidden rounded-2xl border border-indigo-200 bg-slate-50 p-3">

                    <img
                      src={optimizeImage(form.image, 500)}
                      alt="Main product preview"
                      className="h-56 w-full rounded-xl object-contain"
                    />

                    <div className="mt-3 flex flex-wrap justify-center gap-3">

                      <label
                        htmlFor="main-product-upload"
                        className={`cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white ${
                          busy
                            ? "pointer-events-none opacity-50"
                            : ""
                        }`}
                      >
                        Change Image
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setField("image", "")
                        }
                        disabled={busy || descriptionUploading}
                        className="flex items-center gap-1 rounded-lg bg-red-50 px-4 py-2 text-xs font-bold text-red-600 disabled:opacity-50"
                      >
                        <Trash2 size={14} />
                        Remove
                      </button>

                    </div>
                  </div>
                ) : (
                  <label
                    htmlFor="main-product-upload"
                    className={`flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/60 px-5 py-8 text-center transition hover:border-indigo-500 hover:bg-indigo-50 ${
                      busy
                        ? "pointer-events-none opacity-50"
                        : "cursor-pointer"
                    }`}
                  >
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm">
                      <ImagePlus size={30} />
                    </div>

                    <p className="mt-4 text-sm font-extrabold text-slate-900">
                      Click to Upload Main Image
                    </p>

                    <p className="mt-2 text-xs text-slate-500">
                      JPG, PNG or WebP
                    </p>

                    <span className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white shadow-sm">
                      Choose Image
                    </span>
                  </label>
                )}
              </div>

              {/* GALLERY IMAGES */}
              <div>
                <h3 className="mb-3 text-sm font-bold text-slate-900">
                  Product Gallery ({form.images.length}/4)
                </h3>

                <input
                  id="gallery-product-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={
                    busy || form.images.length >= 4
                  }
                  onChange={(event) =>
                    uploadImage(event, false)
                  }
                  className="sr-only"
                />

                <label
                  htmlFor="gallery-product-upload"
                  className={`flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50 ${
                    busy || form.images.length >= 4
                      ? "pointer-events-none cursor-not-allowed opacity-50"
                      : "cursor-pointer"
                  }`}
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm">
                    <ImagePlus size={30} />
                  </div>

                  <p className="mt-4 text-sm font-extrabold text-slate-900">
                    Add Gallery Images
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    Select up to 4 product images
                  </p>

                  <span className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white shadow-sm">
                    Choose Images
                  </span>
                </label>

                {/* GALLERY PREVIEW */}
                {form.images.length > 0 && (
                  <div className="mt-4 grid grid-cols-4 gap-3">

                    {form.images.map((src, index) => (
                      <div
                        key={index}
                        className="group relative"
                      >
                        <img
                          src={optimizeImage(src, 240)}
                          alt={`Gallery ${index + 1}`}
                          className="aspect-square w-full rounded-xl border border-slate-200 object-cover"
                        />

                        <button
                          type="button"
                          aria-label={`Remove gallery image ${index + 1}`}
                          disabled={busy || descriptionUploading}
                          onClick={() =>
                            removeGalleryImage(index)
                          }
                          className="absolute -right-1 -top-1 rounded-full bg-red-600 p-1.5 text-white shadow-sm disabled:opacity-50"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}

                  </div>
                )}

              </div>
            </div>

            {/* UPLOAD STATUS */}
            {busy && (
              <p
                role="status"
                className="mt-5 rounded-lg bg-indigo-50 p-3 text-sm font-semibold text-indigo-600"
              >
                {uploadProgress > 0
                  ? `Uploading image to Cloudinary: ${uploadProgress}%`
                  : "Saving product to Neon. Please do not leave this page."}
              </p>
            )}

            {busy && uploadProgress > 0 && (
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={uploadProgress}
              >
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{
                    width: `${uploadProgress}%`,
                  }}
                />
              </div>
            )}

          </section>

          {/* VISIBILITY */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

            <h2 className="text-lg font-extrabold text-slate-900">
              Visibility & Badges
            </h2>

            <div className="mt-5 flex flex-wrap gap-6">

              {[
                ["isActive", "Active"],
                ["isFeatured", "Featured Product"],
                ["isBestSeller", "Best Seller"],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2 text-sm font-semibold"
                >
                  <input
                    type="checkbox"
                    checked={!!form[key]}
                    disabled={busy || descriptionUploading}
                    onChange={(event) =>
                      setField(
                        key,
                        event.target.checked
                      )
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />

                  {label}
                </label>
              ))}

            </div>
          </section>

          {/* FORM BUTTONS */}
          <div className="flex flex-wrap items-center justify-end gap-3">

            <Link
              to="/admin/products"
              className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-600"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={busy || descriptionUploading}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save size={17} />

              {descriptionUploading
                ? "Uploading description images..."
                : busy
                ? "Saving..."
                : id
                ? "Save Changes"
                : "Create Product"}
            </button>

          </div>

        </form>
      </div>
    </main>
  );
}
