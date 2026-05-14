-- =====================================================
-- Enterprise IT Inventory — The Kinetic Vault
-- Seed Data: 7 Departments, Users, Categories, Assets
-- Password for all demo users: vault1234
-- bcrypt hash of 'vault1234' (10 rounds)
-- =====================================================

-- ─── Departments ────────────────────────────────────
INSERT INTO departments (id, name) VALUES
  ('d0000001-0000-0000-0000-000000000001', 'Production'),
  ('d0000001-0000-0000-0000-000000000002', 'Logistics'),
  ('d0000001-0000-0000-0000-000000000003', 'RMQC'),
  ('d0000001-0000-0000-0000-000000000004', 'Admin'),
  ('d0000001-0000-0000-0000-000000000005', 'Procurement'),
  ('d0000001-0000-0000-0000-000000000006', 'Finance'),
  ('d0000001-0000-0000-0000-000000000007', 'BOD')
ON CONFLICT (name) DO NOTHING;

-- ─── Asset Categories ───────────────────────────────
INSERT INTO asset_categories (id, name, icon, default_eol_years, schema_template) VALUES
  ('c0000001-0000-0000-0000-000000000001', 'Laptop',           'laptop_mac',   5, '{"fields":["model","cpu","ram","storage","serial_number"]}'),
  ('c0000001-0000-0000-0000-000000000002', 'Desktop PC',       'computer',     6, '{"fields":["model","cpu","ram","storage","serial_number"]}'),
  ('c0000001-0000-0000-0000-000000000003', 'Server',           'dns',          7, '{"fields":["model","cpu","ram","storage","ip_address","rack_position"]}'),
  ('c0000001-0000-0000-0000-000000000004', 'Network Switch',   'hub',          8, '{"fields":["model","ports","ip_address","firmware"]}'),
  ('c0000001-0000-0000-0000-000000000005', 'Access Point',     'wifi',         6, '{"fields":["model","ip_address","ssid","firmware"]}'),
  ('c0000001-0000-0000-0000-000000000006', 'Mobile Phone',     'smartphone',   3, '{"fields":["model","imei","phone_number","os_version"]}'),
  ('c0000001-0000-0000-0000-000000000007', 'CCTV Camera',      'videocam',     5, '{"fields":["model","resolution","location_detail","ip_address"]}'),
  ('c0000001-0000-0000-0000-000000000008', 'Software License', 'description',  3, '{"fields":["vendor","license_key","seats","expiry_date"]}')
ON CONFLICT (name) DO NOTHING;

-- ─── Users ──────────────────────────────────────────
-- All passwords = 'vault1234'
-- Hash generated: $2a$10$rGhbK5xQy4F8jKz1ZN6FeOyVpXk7GqaQ7mLs0JdW3xE5iVA0Y1Oy
INSERT INTO users (id, name, email, password_hash, role, department_id, status) VALUES
  -- SuperAdmin
  ('e0000001-0000-0000-0000-000000000001', 'System Admin',     'admin@vault.local',     '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'SuperAdmin',  'd0000001-0000-0000-0000-000000000004', 'Active'),
  -- Admin (DeptManagers)
  ('e0000001-0000-0000-0000-000000000002', 'Tran Ngoc Anh',    'tran.a@vault.local',    '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'DeptManager', 'd0000001-0000-0000-0000-000000000001', 'Active'),
  ('e0000001-0000-0000-0000-000000000003', 'Pham Van Cuong',   'pham.c@vault.local',    '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'DeptManager', 'd0000001-0000-0000-0000-000000000003', 'Active'),
  ('e0000001-0000-0000-0000-000000000004', 'Nguyen Thi Dung',  'nguyen.d@vault.local',  '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'DeptManager', 'd0000001-0000-0000-0000-000000000002', 'Active'),
  ('e0000001-0000-0000-0000-000000000005', 'Vo Van An',        'vo.e@vault.local',      '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'DeptManager', 'd0000001-0000-0000-0000-000000000006', 'Active'),
  ('e0000001-0000-0000-0000-000000000006', 'Le Minh Tuan',     'le.t@vault.local',      '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'DeptManager', 'd0000001-0000-0000-0000-000000000005', 'Active'),
  ('e0000001-0000-0000-0000-000000000007', 'Hoang Quoc Bao',   'hoang.b@vault.local',   '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'DeptManager', 'd0000001-0000-0000-0000-000000000007', 'Active'),
  -- Users (Employees)
  ('e0000001-0000-0000-0000-000000000010', 'Bui Thanh Hang',   'bui.h@vault.local',     '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'Employee',    'd0000001-0000-0000-0000-000000000001', 'Active'),
  ('e0000001-0000-0000-0000-000000000011', 'Do Quang Huy',     'do.h@vault.local',      '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'Employee',    'd0000001-0000-0000-0000-000000000002', 'Active'),
  ('e0000001-0000-0000-0000-000000000012', 'Mai Lan Phuong',   'mai.p@vault.local',     '$2a$10$AtPB/aDdQjndMM6cMTKT6ejlyZuURoq.CIeGAQ6pD30OmHYt4Zd8.', 'Employee',    'd0000001-0000-0000-0000-000000000006', 'Active')
ON CONFLICT (email) DO NOTHING;

-- Link managers to departments
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000002' WHERE id = 'd0000001-0000-0000-0000-000000000001';
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000004' WHERE id = 'd0000001-0000-0000-0000-000000000002';
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000003' WHERE id = 'd0000001-0000-0000-0000-000000000003';
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000001' WHERE id = 'd0000001-0000-0000-0000-000000000004';
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000006' WHERE id = 'd0000001-0000-0000-0000-000000000005';
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000005' WHERE id = 'd0000001-0000-0000-0000-000000000006';
UPDATE departments SET manager_id = 'e0000001-0000-0000-0000-000000000007' WHERE id = 'd0000001-0000-0000-0000-000000000007';

-- ─── Locations ──────────────────────────────────────
INSERT INTO locations (id, name, building, floor) VALUES
  ('a1000001-0000-0000-0000-000000000001', 'Van phong tang 1',       'Toa nha chinh', '1'),
  ('a1000001-0000-0000-0000-000000000002', 'Van phong tang 2',       'Toa nha chinh', '2'),
  ('a1000001-0000-0000-0000-000000000003', 'Nha xuong san xuat',     'Nha may',        '1'),
  ('a1000001-0000-0000-0000-000000000004', 'Kho hang',               'Nha kho',        '1'),
  ('a1000001-0000-0000-0000-000000000005', 'Phong server',           'Toa nha chinh', '2')
ON CONFLICT DO NOTHING;

-- ─── Sample Assets ──────────────────────────────────
INSERT INTO assets (id, asset_tag, name, category_id, assigned_user_id, department_id, location_id, current_status, purchase_cost, start_using_date, warranty_expires, details) VALUES
  ('a0000001-0000-0000-0000-000000000001', 'LT-2024-001', 'Dell Latitude 5540',
   'c0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000002', 'd0000001-0000-0000-0000-000000000001', 'a1000001-0000-0000-0000-000000000003',
   'Active', 1200.00, '2024-03-15', '2027-03-15',
   '{"model":"Latitude 5540","cpu":"Intel i7-1365U","ram":"16GB","storage":"512GB SSD","serial_number":"DL5540A001"}'),

  ('a0000001-0000-0000-0000-000000000002', 'PC-2023-042', 'Dell OptiPlex 7000',
   'c0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000010', 'd0000001-0000-0000-0000-000000000001', 'a1000001-0000-0000-0000-000000000003',
   'Active', 950.00, '2023-06-20', '2026-06-20',
   '{"model":"OptiPlex 7000","cpu":"Intel i5-12500","ram":"8GB","storage":"256GB SSD","serial_number":"OP7000B042"}'),

  ('a0000001-0000-0000-0000-000000000003', 'CC-2024-005', 'Hikvision DS-2CD2143G2',
   'c0000001-0000-0000-0000-000000000007', NULL, 'd0000001-0000-0000-0000-000000000001', 'a1000001-0000-0000-0000-000000000003',
   'Active', 320.00, '2024-01-10', '2027-01-10',
   '{"model":"DS-2CD2143G2","resolution":"4MP","location_detail":"Cong nha xuong","ip_address":"192.168.1.201"}'),

  ('a0000001-0000-0000-0000-000000000004', 'LT-2024-010', 'HP ProBook 450 G10',
   'c0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000004', 'd0000001-0000-0000-0000-000000000002', 'a1000001-0000-0000-0000-000000000004',
   'Active', 1050.00, '2024-05-01', '2027-05-01',
   '{"model":"ProBook 450 G10","cpu":"Intel i5-1335U","ram":"16GB","storage":"512GB SSD","serial_number":"HP450G10C010"}'),

  ('a0000001-0000-0000-0000-000000000005', 'MB-2024-003', 'Samsung Galaxy A54',
   'c0000001-0000-0000-0000-000000000006', 'e0000001-0000-0000-0000-000000000011', 'd0000001-0000-0000-0000-000000000002', 'a1000001-0000-0000-0000-000000000004',
   'Active', 380.00, '2024-02-14', '2026-02-14',
   '{"model":"Galaxy A54","imei":"354012345678901","phone_number":"0901234567","os_version":"Android 14"}'),

  ('a0000001-0000-0000-0000-000000000006', 'LT-2024-020', 'MacBook Pro 16 M3 Max',
   'c0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000001', 'd0000001-0000-0000-0000-000000000004', 'a1000001-0000-0000-0000-000000000002',
   'Active', 3499.00, '2024-03-01', '2027-03-01',
   '{"model":"MacBook Pro 16 M3 Max","cpu":"Apple M3 Max","ram":"36GB","storage":"1TB SSD","serial_number":"C02X1234ABCD"}'),

  ('a0000001-0000-0000-0000-000000000007', 'SV-2023-001', 'Dell PowerEdge R750',
   'c0000001-0000-0000-0000-000000000003', NULL, 'd0000001-0000-0000-0000-000000000004', 'a1000001-0000-0000-0000-000000000005',
   'Active', 8500.00, '2023-01-15', '2028-01-15',
   '{"model":"PowerEdge R750","cpu":"Xeon Gold 5318Y x2","ram":"128GB ECC","storage":"4x 960GB SSD RAID10","ip_address":"192.168.1.10","rack_position":"U12-U14"}'),

  ('a0000001-0000-0000-0000-000000000008', 'SW-2023-002', 'Cisco Catalyst 9300-48P',
   'c0000001-0000-0000-0000-000000000004', NULL, 'd0000001-0000-0000-0000-000000000004', 'a1000001-0000-0000-0000-000000000005',
   'Active', 4200.00, '2023-01-15', '2028-01-15',
   '{"model":"Catalyst 9300-48P","ports":"48x 1GbE PoE+","ip_address":"192.168.1.1","firmware":"IOS XE 17.9.4"}'),

  ('a0000001-0000-0000-0000-000000000009', 'AP-2024-001', 'Ubiquiti U6 Enterprise',
   'c0000001-0000-0000-0000-000000000005', NULL, 'd0000001-0000-0000-0000-000000000004', 'a1000001-0000-0000-0000-000000000002',
   'Active', 350.00, '2024-02-01', '2027-02-01',
   '{"model":"U6 Enterprise","ip_address":"192.168.1.50","ssid":"VAULT-CORP","firmware":"7.0.83"}'),

  ('a0000001-0000-0000-0000-000000000010', 'LT-2024-030', 'Lenovo ThinkPad X1 Carbon',
   'c0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000005', 'd0000001-0000-0000-0000-000000000006', 'a1000001-0000-0000-0000-000000000001',
   'Active', 1800.00, '2024-04-10', '2027-04-10',
   '{"model":"ThinkPad X1 Carbon Gen 11","cpu":"Intel i7-1365U","ram":"16GB","storage":"512GB SSD","serial_number":"PF4L1234"}'),

  ('a0000001-0000-0000-0000-000000000011', 'SL-2024-001', 'Microsoft 365 Business',
   'c0000001-0000-0000-0000-000000000008', NULL, 'd0000001-0000-0000-0000-000000000006', NULL,
   'Active', 1200.00, '2024-01-01', '2025-01-01',
   '{"vendor":"Microsoft","license_key":"XXXXX-XXXXX-XXXXX","seats":25,"expiry_date":"2025-01-01"}'),

  ('a0000001-0000-0000-0000-000000000012', 'PC-2024-050', 'HP EliteDesk 800 G9',
   'c0000001-0000-0000-0000-000000000002', 'e0000001-0000-0000-0000-000000000003', 'd0000001-0000-0000-0000-000000000003', 'a1000001-0000-0000-0000-000000000003',
   'Active', 1100.00, '2024-02-20', '2027-02-20',
   '{"model":"EliteDesk 800 G9","cpu":"Intel i7-12700","ram":"32GB","storage":"1TB SSD","serial_number":"HP800G9X050"}'),

  ('a0000001-0000-0000-0000-000000000013', 'LT-2023-040', 'Dell Latitude 3540',
   'c0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000006', 'd0000001-0000-0000-0000-000000000005', 'a1000001-0000-0000-0000-000000000001',
   'Active', 850.00, '2023-09-01', '2026-09-01',
   '{"model":"Latitude 3540","cpu":"Intel i5-1335U","ram":"8GB","storage":"256GB SSD","serial_number":"DL3540D040"}'),

  ('a0000001-0000-0000-0000-000000000014', 'LT-2024-050', 'MacBook Air 15 M3',
   'c0000001-0000-0000-0000-000000000001', 'e0000001-0000-0000-0000-000000000007', 'd0000001-0000-0000-0000-000000000007', 'a1000001-0000-0000-0000-000000000002',
   'Active', 1799.00, '2024-06-01', '2027-06-01',
   '{"model":"MacBook Air 15 M3","cpu":"Apple M3","ram":"16GB","storage":"512GB SSD","serial_number":"C02Y5678EFGH"}'),

  ('a0000001-0000-0000-0000-000000000015', 'PC-2019-099', 'Dell OptiPlex 3060 (OLD)',
   'c0000001-0000-0000-0000-000000000002', NULL, 'd0000001-0000-0000-0000-000000000001', 'a1000001-0000-0000-0000-000000000004',
   'Wait Scrap', 550.00, '2019-03-01', '2022-03-01',
   '{"model":"OptiPlex 3060","cpu":"Intel i3-8100","ram":"4GB","storage":"500GB HDD","serial_number":"OP3060OLD099"}')

ON CONFLICT (asset_tag) DO NOTHING;

-- ─── Sample Requests ────────────────────────────────
INSERT INTO requests (id, requested_by, asset_id, type, priority, title, description, status) VALUES
  ('b1000001-0000-0000-0000-000000000001',
   'e0000001-0000-0000-0000-000000000010', 'a0000001-0000-0000-0000-000000000002',
   'Repair', 'High', 'PC khong khoi dong duoc',
   'Desktop PC OptiPlex 7000 o nha xuong bi treo khi khoi dong, da thu restart nhieu lan.', 'New'),

  ('b1000001-0000-0000-0000-000000000002',
   'e0000001-0000-0000-0000-000000000011', NULL,
   'New Equipment', 'Medium', 'Xin cap them man hinh cho kho',
   'Kho hang can them 1 man hinh 24 inch de theo doi phan mem WMS.', 'In Progress'),

  ('b1000001-0000-0000-0000-000000000003',
   'e0000001-0000-0000-0000-000000000012', 'a0000001-0000-0000-0000-000000000011',
   'Replace', 'Low', 'Gia han license Microsoft 365',
   'License Microsoft 365 sap het han ngay 01/01/2025, can gia han.', 'Resolved')

ON CONFLICT DO NOTHING;
