-- Retail: fruit / los gewicht — prijs per kg (geen barcode nodig).
ALTER TABLE menu_products
  DROP CONSTRAINT IF EXISTS menu_products_retail_sale_unit_check;

ALTER TABLE menu_products
  ADD CONSTRAINT menu_products_retail_sale_unit_check
  CHECK (
    retail_sale_unit IS NULL
    OR retail_sale_unit IN ('stuk', 'doos', 'bak', 'pallet', 'kg')
  );