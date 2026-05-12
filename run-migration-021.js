require('dotenv').config();
const db = require('./src/config/database');

async function main() {
  try {
    console.log('▶ Running data migration from staff_roster to assets...');
    await db.raw(`
      DO $$
      DECLARE
        personnel_cat_id UUID;
      BEGIN
        -- Lấy id của category Nhân viên
        SELECT id INTO personnel_cat_id FROM asset_categories WHERE name = 'Nhân viên' LIMIT 1;

        IF personnel_cat_id IS NULL THEN
          RAISE NOTICE 'Category "Nhân viên" not found, skipping staff_roster migration';
          RETURN;
        END IF;

        -- Chỉ migrate nếu bảng staff_roster tồn tại
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'staff_roster') THEN
          INSERT INTO assets (
            name, category_id, is_personnel,
            employee_email, employee_phone, employee_position,
            employee_start_date, employee_end_date,
            current_status, factory_id,
            department_id,
            notes,
            created_at
          )
          SELECT
            sr.full_name,
            personnel_cat_id,
            TRUE,
            sr.email,
            NULL, -- staff_roster did not have phone number columns
            sr.position,
            sr.start_date,
            sr.end_date,
            CASE
              WHEN sr.status = 'Terminated' THEN 'Terminated'
              WHEN sr.status = 'Inactive'   THEN 'Inactive'
              ELSE 'Active'
            END,
            sr.factory_id,
            (SELECT d.id FROM departments d
             WHERE d.name ILIKE sr.department_name AND d.factory_id = sr.factory_id LIMIT 1),
            sr.notes,
            sr.created_at
          FROM staff_roster sr
          WHERE sr.deleted_at IS NULL
            -- Tránh duplicate nếu chạy lại migration
            AND NOT EXISTS (
              SELECT 1 FROM assets a
              WHERE a.is_personnel = TRUE
                AND a.employee_email = sr.email
                AND a.factory_id = sr.factory_id
            );

          RAISE NOTICE 'staff_roster migration completed';
        ELSE
          RAISE NOTICE 'staff_roster table not found, skipping migration';
        END IF;
      END $$;
    `);
    console.log('✅ Migration completed successfully!');
  } catch (err) {
    console.error('❌ Error executing migration:', err.message);
  } finally {
    await db.destroy();
  }
}

main();
