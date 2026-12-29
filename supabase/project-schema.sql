


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "name" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."customers" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "name" "text" NOT NULL,
    "phone" "text",
    "email" "text" DEFAULT ''::"text",
    "address" "text",
    "city" "text" DEFAULT ''::"text",
    "postal_code" "text" DEFAULT ''::"text",
    "credit_limit" numeric DEFAULT 0,
    "credit_used" numeric DEFAULT 0,
    "total_spent" numeric DEFAULT 0,
    "total_transactions" numeric DEFAULT 0,
    "last_transaction" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."customers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."debts" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "type" "text" DEFAULT 'receivable'::"text",
    "customer_id" "text",
    "customer_name" "text" DEFAULT ''::"text",
    "supplier_id" "text",
    "supplier_name" "text" DEFAULT ''::"text",
    "amount" numeric DEFAULT 0,
    "paid_amount" numeric DEFAULT 0,
    "description" "text" DEFAULT ''::"text",
    "due_date" timestamp with time zone,
    "status" "text" DEFAULT 'unpaid'::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."debts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."discounts" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "code" "text",
    "name" "text" DEFAULT ''::"text",
    "type" "text" DEFAULT 'percentage'::"text",
    "value" numeric DEFAULT 0,
    "min_purchase" numeric DEFAULT 0,
    "max_discount" numeric DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "usage_limit" numeric DEFAULT 0,
    "usage_count" numeric DEFAULT 0,
    "valid_from" timestamp with time zone,
    "valid_until" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."discounts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expenses" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "name" "text" DEFAULT ''::"text",
    "amount" numeric DEFAULT 0,
    "category" "text" DEFAULT 'Lainnya'::"text",
    "date" timestamp with time zone,
    "notes" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."expenses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "name" "text" NOT NULL,
    "sku" "text",
    "category" "text" DEFAULT 'Umum'::"text",
    "price_retail" numeric DEFAULT 0,
    "price_wholesale" numeric DEFAULT 0,
    "price_cost" numeric DEFAULT 0,
    "stock" numeric DEFAULT 0,
    "stock_damaged" numeric DEFAULT 0,
    "min_stock" numeric DEFAULT 0,
    "description" "text",
    "barcode" "text",
    "branch_data" "jsonb" DEFAULT '{}'::"jsonb",
    "image_url" "text",
    "supplier_id" "text",
    "supplier_name" "text",
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "synced_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."restocks" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "restock_date" timestamp with time zone,
    "product_id" "text",
    "product_name" "text" DEFAULT ''::"text",
    "product_sku" "text" DEFAULT ''::"text",
    "qty" numeric DEFAULT 0,
    "price_buy" numeric DEFAULT 0,
    "total_cost" numeric DEFAULT 0,
    "stock_before" numeric DEFAULT 0,
    "stock_after" numeric DEFAULT 0,
    "supplier_id" "text",
    "supplier_name" "text" DEFAULT ''::"text",
    "invoice_number" "text" DEFAULT ''::"text",
    "notes" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."restocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."returs" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "retur_date" timestamp with time zone,
    "condition" "text" DEFAULT 'good'::"text",
    "type" "text" DEFAULT 'sale_return'::"text",
    "product_id" "text",
    "product_name" "text" DEFAULT ''::"text",
    "product_sku" "text" DEFAULT ''::"text",
    "qty" numeric DEFAULT 0,
    "price" numeric DEFAULT 0,
    "total_refund" numeric DEFAULT 0,
    "reason" "text" DEFAULT ''::"text",
    "customer_name" "text" DEFAULT ''::"text",
    "transaction_id" "text",
    "supplier_name" "text" DEFAULT ''::"text",
    "supplier_id" "text",
    "invoice_number" "text" DEFAULT ''::"text",
    "notes" "text" DEFAULT ''::"text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."returs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sales" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "total" numeric DEFAULT 0,
    "subtotal" numeric DEFAULT 0,
    "discount_amount" numeric DEFAULT 0,
    "items" "jsonb" DEFAULT '[]'::"jsonb",
    "customer_name" "text" DEFAULT ''::"text",
    "payment_method" "text" DEFAULT 'cash'::"text",
    "paid_amount" numeric DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."sales" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."suppliers" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "name" "text" NOT NULL,
    "phone" "text",
    "email" "text" DEFAULT ''::"text",
    "address" "text",
    "city" "text" DEFAULT ''::"text",
    "contact_person" "text",
    "npwp" "text",
    "is_active" boolean DEFAULT true,
    "notes" "text",
    "product_count" numeric DEFAULT 0,
    "total_purchases" numeric DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."suppliers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."transactions" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "transaction_type" "text" DEFAULT 'penjualan'::"text",
    "transaction_date" timestamp with time zone DEFAULT "now"(),
    "customer_id" "text",
    "supplier_id" "text",
    "items" "jsonb" DEFAULT '[]'::"jsonb",
    "total_amount" numeric DEFAULT 0,
    "paid_amount" numeric DEFAULT 0,
    "payment_method" "text" DEFAULT 'tunai'::"text",
    "notes" "text",
    "cashier_id" "text",
    "is_draft" boolean DEFAULT false,
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "synced_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."transactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "text" NOT NULL,
    "branch_id" "text" DEFAULT ''::"text",
    "username" "text",
    "password" "text",
    "name" "text" DEFAULT ''::"text",
    "role" "text" DEFAULT 'kasir'::"text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."users" OWNER TO "postgres";


ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."customers"
    ADD CONSTRAINT "customers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."debts"
    ADD CONSTRAINT "debts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."discounts"
    ADD CONSTRAINT "discounts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."restocks"
    ADD CONSTRAINT "restocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."returs"
    ADD CONSTRAINT "returs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sales"
    ADD CONSTRAINT "sales_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."suppliers"
    ADD CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."transactions"
    ADD CONSTRAINT "transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_username_key" UNIQUE ("username");



CREATE INDEX "idx_customers_updated" ON "public"."customers" USING "btree" ("updated_at");



CREATE INDEX "idx_debts_status" ON "public"."debts" USING "btree" ("status");



CREATE INDEX "idx_debts_type" ON "public"."debts" USING "btree" ("type");



CREATE INDEX "idx_discounts_code" ON "public"."discounts" USING "btree" ("code");



CREATE INDEX "idx_expenses_date" ON "public"."expenses" USING "btree" ("date");



CREATE INDEX "idx_products_updated" ON "public"."products" USING "btree" ("updated_at");



CREATE INDEX "idx_restocks_product" ON "public"."restocks" USING "btree" ("product_id");



CREATE INDEX "idx_returs_product" ON "public"."returs" USING "btree" ("product_id");



CREATE INDEX "idx_returs_type" ON "public"."returs" USING "btree" ("type");



CREATE INDEX "idx_sales_created" ON "public"."sales" USING "btree" ("created_at");



CREATE INDEX "idx_suppliers_updated" ON "public"."suppliers" USING "btree" ("updated_at");



CREATE INDEX "idx_transactions_date" ON "public"."transactions" USING "btree" ("transaction_date");



CREATE INDEX "idx_users_username" ON "public"."users" USING "btree" ("username");



CREATE POLICY "Allow all for anon" ON "public"."categories" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."customers" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."debts" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."discounts" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."expenses" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."products" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."restocks" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."returs" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."sales" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."suppliers" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."transactions" USING (true) WITH CHECK (true);



CREATE POLICY "Allow all for anon" ON "public"."users" USING (true) WITH CHECK (true);



ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."customers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."debts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."discounts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."expenses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."restocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."returs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sales" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."suppliers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";



GRANT ALL ON TABLE "public"."categories" TO "anon";
GRANT ALL ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT ALL ON TABLE "public"."customers" TO "anon";
GRANT ALL ON TABLE "public"."customers" TO "authenticated";
GRANT ALL ON TABLE "public"."customers" TO "service_role";



GRANT ALL ON TABLE "public"."debts" TO "anon";
GRANT ALL ON TABLE "public"."debts" TO "authenticated";
GRANT ALL ON TABLE "public"."debts" TO "service_role";



GRANT ALL ON TABLE "public"."discounts" TO "anon";
GRANT ALL ON TABLE "public"."discounts" TO "authenticated";
GRANT ALL ON TABLE "public"."discounts" TO "service_role";



GRANT ALL ON TABLE "public"."expenses" TO "anon";
GRANT ALL ON TABLE "public"."expenses" TO "authenticated";
GRANT ALL ON TABLE "public"."expenses" TO "service_role";



GRANT ALL ON TABLE "public"."products" TO "anon";
GRANT ALL ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT ALL ON TABLE "public"."restocks" TO "anon";
GRANT ALL ON TABLE "public"."restocks" TO "authenticated";
GRANT ALL ON TABLE "public"."restocks" TO "service_role";



GRANT ALL ON TABLE "public"."returs" TO "anon";
GRANT ALL ON TABLE "public"."returs" TO "authenticated";
GRANT ALL ON TABLE "public"."returs" TO "service_role";



GRANT ALL ON TABLE "public"."sales" TO "anon";
GRANT ALL ON TABLE "public"."sales" TO "authenticated";
GRANT ALL ON TABLE "public"."sales" TO "service_role";



GRANT ALL ON TABLE "public"."suppliers" TO "anon";
GRANT ALL ON TABLE "public"."suppliers" TO "authenticated";
GRANT ALL ON TABLE "public"."suppliers" TO "service_role";



GRANT ALL ON TABLE "public"."transactions" TO "anon";
GRANT ALL ON TABLE "public"."transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."transactions" TO "service_role";



GRANT ALL ON TABLE "public"."users" TO "anon";
GRANT ALL ON TABLE "public"."users" TO "authenticated";
GRANT ALL ON TABLE "public"."users" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







