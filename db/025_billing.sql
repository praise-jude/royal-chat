-- Paid plans: product catalogue (admin editable), orders (Paystack), entitlements. Additive only.
CREATE TABLE products (
  key text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  kind text NOT NULL CHECK (kind IN ('subscription', 'service')),
  price_ngn int NOT NULL DEFAULT 0 CHECK (price_ngn BETWEEN 0 AND 100000000),
  period_days int,
  qty bigint NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  available boolean NOT NULL DEFAULT false,
  sort int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES products(key),
  amount_ngn int NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  reference text NOT NULL UNIQUE,
  email text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX orders_user_idx ON orders (user_id, created_at DESC);
CREATE INDEX orders_paid_idx ON orders (paid_at DESC) WHERE status = 'paid';
CREATE TABLE entitlements (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES products(key),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  qty bigint NOT NULL DEFAULT 0,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entitlements_user_idx ON entitlements (user_id, product_key);

INSERT INTO products (key, name, description, kind, price_ngn, period_days, qty, enabled, available, sort) VALUES
 ('premium_monthly', 'Royal Premium (monthly)', 'Gold crown, double daily coins, more pinned chats and scheduled messages, smart auto-reply.', 'subscription', 1500, 30, 0, true, true, 10),
 ('premium_yearly', 'Royal Premium (yearly)', 'Everything in Premium for a full year at a lower price.', 'subscription', 15000, 365, 0, true, true, 11),
 ('business_pro', 'Royal Business Pro', 'Up to 500 catalogue items and 100 quick replies (free accounts: 10 items and 5 replies).', 'subscription', 3000, 30, 0, true, true, 20),
 ('storage_10gb', 'Cloud storage +10 GB', 'Adds 10 GB of space for photos, videos and files (free accounts: 1 GB).', 'subscription', 500, 30, 10737418240, true, true, 30),
 ('storage_50gb', 'Cloud storage +50 GB', 'Adds 50 GB of space for photos, videos and files.', 'subscription', 1500, 30, 53687091200, true, true, 31),
 ('verified_business', 'Verified Business', 'We review your business and, once approved, add the verified tick to your profile.', 'service', 10000, NULL, 0, true, true, 40),
 ('ai_credits', 'AI credits', 'Extra AI usage packages. Coming soon: the AI assistant is not built yet.', 'service', 1000, NULL, 0, false, false, 50),
 ('creator_tools', 'Creator tools', 'Premium services for creators. Coming soon.', 'subscription', 2500, 30, 0, false, false, 60),
 ('event_services', 'Event ticketing', 'Ticketing service fees for event organisers. Coming soon: Events are not built yet.', 'service', 0, NULL, 0, false, false, 70),
 ('api_access', 'API access', 'Paid developer API plans. Coming soon: the Developer Centre is not built yet.', 'subscription', 5000, 30, 0, false, false, 80),
 ('meetings_pro', 'Video meetings Pro', 'Premium meeting features. Coming soon: group meetings are not built yet.', 'subscription', 2000, 30, 0, false, false, 90);
GRANT ALL ON products, orders, entitlements TO royalchat_app;
GRANT USAGE, SELECT ON SEQUENCE entitlements_id_seq TO royalchat_app;
