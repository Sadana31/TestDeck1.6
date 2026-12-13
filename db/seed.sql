-- Sample data. Run with: npm run seed (in the server folder)
DECLARE @web int, @adm int, @auth int, @inv int, @stock int, @rep int, @t int;
INSERT INTO applications (name) VALUES (N'Web Portal'); SET @web = SCOPE_IDENTITY();
INSERT INTO applications (name) VALUES (N'Admin Console'); SET @adm = SCOPE_IDENTITY();
INSERT INTO modules (application_id, name) VALUES (@web, N'Authentication'); SET @auth = SCOPE_IDENTITY();
INSERT INTO modules (application_id, name) VALUES (@web, N'Inventory'); SET @inv = SCOPE_IDENTITY();
INSERT INTO modules (application_id, parent_id, name) VALUES (@web, @inv, N'Stock'); SET @stock = SCOPE_IDENTITY();
INSERT INTO modules (application_id, name) VALUES (@adm, N'Reports'); SET @rep = SCOPE_IDENTITY();

INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@web, @auth, N'Valid user can log in' + CHAR(10) + N'Use a normal user account', N'Dashboard is shown', N'Reviewed');
SET @t = SCOPE_IDENTITY();
INSERT INTO testSteps (test_case_id, position, action, expected) VALUES
  (@t, 1, N'Open the Login page', N''), (@t, 2, N'Enter valid credentials and click Sign in', N'Dashboard opens');
INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@web, @auth, N'Wrong password is rejected', N'Error message, user stays on Login', N'Reviewed');
SET @t = SCOPE_IDENTITY();
INSERT INTO testSteps (test_case_id, position, action, expected) VALUES (@t, 1, N'Enter a wrong password and click Sign in', N'Error message is shown');
INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@web, @inv, N'Add a new inventory item', N'Item appears in the grid', N'Reviewed');
SET @t = SCOPE_IDENTITY();
INSERT INTO testSteps (test_case_id, position, action, expected) VALUES
  (@t, 1, N'Click Add New', N''), (@t, 2, N'Fill the fields and click Save', N'Item appears in the grid');
INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@web, @stock, N'Stock count updates after an item is added', N'Count goes up by one', N'In Review');
INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@web, NULL, N'Application opens on the home page', N'Home page is shown', N'Draft');
INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@adm, @rep, N'Export report as CSV', N'CSV file downloads', N'Draft');
INSERT INTO testCases (application_id, module_id, description, expected_result, status)
  VALUES (@adm, @rep, N'Old report layout (replaced)', N'Not used any more', N'Obsolete');
