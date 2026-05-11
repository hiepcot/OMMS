-- Drop the old constraint FIRST so we can update the roles
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

-- Change the default value
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'User';

-- Update user roles
UPDATE users SET role = 'Admin' WHERE role = 'DeptManager';
UPDATE users SET role = 'User' WHERE role = 'Employee';
UPDATE users SET role = 'User' WHERE role NOT IN ('SuperAdmin', 'Admin', 'SuperUser', 'User');

-- Add new constraint
ALTER TABLE users ADD CONSTRAINT users_role_check 
  CHECK (role IN ('SuperAdmin', 'Admin', 'SuperUser', 'User'));
