# TestKindle1.8

A free, open-source tool to **write manual test cases, run them with your team, and see the results**.

This guide is written for people who are **not programmers**. Follow the steps in order, do not skip any, and copy the commands exactly.

---

## Contents

1. [What you get](#1-what-you-get)
2. [What you need before you start](#2-what-you-need-before-you-start)
3. [Step A: install Node.js](#3-step-a-install-nodejs)
4. [Step B: install SQL Server and SSMS](#4-step-b-install-sql-server-and-ssms)
5. [Step C: switch SQL Server settings on](#5-step-c-switch-sql-server-settings-on)
6. [Step D: unzip TestDeck](#6-step-d-unzip-testdeck)
7. [Step E: tell TestDeck how to reach SQL Server](#7-step-e-tell-testdeck-how-to-reach-sql-server)
8. [Step F: install and build TestDeck](#8-step-f-install-and-build-testdeck)
9. [Step G: start TestDeck](#9-step-g-start-testdeck)
10. [Step H: first login](#10-step-h-first-login)
11. [Every day: start and stop](#11-every-day-start-and-stop)
12. [Setting up the app (admin)](#12-setting-up-the-app-admin)
13. [Using the app](#13-using-the-app)
14. [Upgrading from an older version](#14-upgrading-from-an-older-version)
15. [Backups (snapshots)](#15-backups-snapshots)
16. [Troubleshooting](#16-troubleshooting)
17. [Security notes](#17-security-notes)
18. [Folder map (for the curious)](#18-folder-map-for-the-curious)

---

## 1. What you get

- **Test cases** with modules, sub modules, steps, expected results and screenshots. Excel import and export.
- **Test runs** (a group of test cases you run together) with cycles. You can set **Environment** (alpha, beta, gamma), **Operating system** and **Device** for a run and for each test case.
- **Dashboard** with pass/fail numbers.
- **Automatic e-mail** when a test case is completed.
- **Sign-in with your company account** (LDAP / Active Directory), or with a password stored in TestDeck.
- **Admin Settings** with a side menu: looks, colours, sign-in, e-mail, users, roles, snapshots and monitoring.
- **Light and dark** look (the moon/sun button at the top right).
- **New in v1.5:** test types (Regression / Smoke), **Test Suites**, test runs created from suites and/or test cases, one **assignee** per run, one run per operating system, **Complete cycle / Complete run**, statistics and a **PDF report**, **execution time tracking**, pagination, lazy loading, personal colours for everyone, a softer dark theme, and modal dialogs instead of browser pop-ups.
- **New in v1.6:** **Projects** at the top of the tree (each project has several applications, each application has a short form such as `ABC`), test case IDs like `ABC-0001`, run IDs like `PRJ-R0001` and cycle IDs like `PRJ-R0001-C1` (editable via the Edit link), **Import steps** from another test case, assignee chosen when a run is created (testers only see their own cases), **several roles per user** plus project/application access, **Forgot password** (a new password is e-mailed), a **language switch**, bin buttons for deleting, and **Windows login for SQL Server**.
- A daily **backup** of the database, kept for 7 days.

**No Docker is needed.**

## 2. What you need before you start

- A Windows computer (Windows 10 or 11, or Windows Server). Admin rights on it.
- An internet connection for the installs.
- About 20 minutes.

Words used in this guide:

| Word | Meaning |
|---|---|
| **Terminal** | The black or blue window where you type commands. On Windows, press the Windows key, type `PowerShell`, press Enter. |
| **Folder path** | The address of a folder, for example `C:\testDeck2.0`. |
| **SQL Server** | The database program that keeps all your test cases. |
| **SSMS** | A free window onto SQL Server so you can look at your data (optional but handy). |

## 3. Step A: install Node.js

Node.js is the engine that runs TestDeck.

1. Open <https://nodejs.org>.
2. Click the big green button that says **LTS** (the recommended one).
3. Run the downloaded file. Click **Next** until it finishes. Keep all the default choices.
4. **Close your terminal and open a new one** (important).
5. Check it worked. Type this and press Enter:

   ```
   node --version
   ```

   You should see a number such as `v22.x.x`. Version 20 or higher is fine.

## 4. Step B: install SQL Server and SSMS

### B1. Install SQL Server

1. Open <https://www.microsoft.com/en-in/sql-server/sql-server-downloads>.
2. Choose one of these (both are free):
   - **Express** is the smallest. Good for a small team.
   - **Developer** has every feature. Good for testing and for bigger teams.
3. Run the installer.
4. Choose **Basic** if you are asked.
5. Wait until it says it finished. **Write down** the instance name it shows. It is `MSSQLSERVER` for a default install, or `SQLEXPRESS` for Express in some cases.

### B2. Install SSMS (optional, but recommended)

1. Open <https://learn.microsoft.com/en-us/ssms/install/install>.
2. Click the download link, run it, and accept the defaults.

## 5. Step C: switch SQL Server settings on

TestDeck connects to SQL Server over the network port, with a user name and password. Two things must be switched on.

### C1. Turn on "SQL Server and Windows" login (mixed mode) and set the `sa` password

**Easy way (use this first)**

1. Open **SSMS**. Connect with **Windows Authentication**.
2. In the left panel, right-click the top server name, then **Properties**.
3. Click **Security**. Choose **SQL Server and Windows Authentication mode**. Click OK.
4. Expand **Security**, then **Logins**. Right-click **sa**, then **Properties**.
5. On **General**, type a strong password (twice). Remember it.
6. Click **Status**. Set Login to **Enabled**. Click OK.
7. Restart SQL Server (see C3).

**If you cannot get into SSMS at all (recovery way)**

Open **PowerShell as Administrator** (right-click it, **Run as administrator**) and type each line, pressing Enter after each:

```
net stop MSSQLSERVER
net start MSSQLSERVER /mSQLCMD
sqlcmd -S . -E -C
```

You see `1>`. Now type these lines. Replace `MyStrongPassw0rd!` with your own password:

```
ALTER LOGIN sa ENABLE;
GO
ALTER LOGIN sa WITH PASSWORD = 'MyStrongPassw0rd!';
GO
EXEC xp_instance_regwrite N'HKEY_LOCAL_MACHINE', N'Software\Microsoft\MSSQLServer\MSSQLServer', N'LoginMode', REG_DWORD, 2;
GO
EXIT
```

Then restart normally:

```
net stop MSSQLSERVER
net start MSSQLSERVER
```

(For a named instance like Express, use `MSSQL$SQLEXPRESS` instead of `MSSQLSERVER`, and `-S .\SQLEXPRESS` in the sqlcmd line.)

### C2. Turn on TCP/IP

1. Press the Windows key, type **SQL Server Configuration Manager**, right-click it, **Run as administrator**.
   (If you get a "WMI access denied" error, you did not run it as administrator.)
2. Open **SQL Server Network Configuration**, then **Protocols for MSSQLSERVER** (or for SQLEXPRESS).
3. Right-click **TCP/IP**, choose **Enable**.
4. Double-click **TCP/IP**, open the **IP Addresses** tab, scroll to the bottom to **IPAll**.
   - Clear **TCP Dynamic Ports** (leave it empty).
   - Set **TCP Port** to `1433`.
5. Click OK.

### C3. Restart SQL Server

In Configuration Manager, click **SQL Server Services**, right-click **SQL Server (MSSQLSERVER)**, choose **Restart**.

### C4. Check that the port is open

In PowerShell:

```
Test-NetConnection 127.0.0.1 -Port 1433
```

You must see `TcpTestSucceeded : True`.

## 6. Step D: unzip TestDeck

1. Right-click `testDeck2.0.zip`, choose **Extract All**.
2. Extract it to a short path such as `C:\`. You now have the folder `C:\testDeck2.0`.
3. Inside you will see the folders `client`, `server` and `db`.

> **Important:** if you still have an older TestDeck folder, do not run commands inside it. Always work in `testDeck2.0`.

## 7. Step E: tell TestDeck how to reach SQL Server

1. Open the folder `C:\testDeck2.0\server`.
2. Find the file `.env.example`. **Copy** it and name the copy `.env`.
   (If you cannot see file extensions: in File Explorer click **View**, then tick **File name extensions**. A file that starts with a dot is normal.)
3. Open `.env` with **Notepad**.
4. Change these lines. Leave the others as they are:

   ```
   MSSQL_SERVER=127.0.0.1
   MSSQL_PORT=1433
   MSSQL_INSTANCE=
   MSSQL_USER=sa
   MSSQL_PASSWORD=the password you chose in step C1
   ```

   - Do not put spaces around the `=`.
   - Do not put quotes around the password.
   - If you use a **named instance** (SQLEXPRESS) with a dynamic port, write `MSSQL_INSTANCE=SQLEXPRESS`. Otherwise leave it empty.
5. Save the file.

TestDeck creates its own database called `testdeck` the first time it starts. You do not have to create it.

## 8. Step F: install and build TestDeck

Do this once.

1. Open PowerShell.
2. Install the server parts:

   ```
   cd C:\testDeck2.0\server
   npm install
   ```

   Wait until it finishes. Yellow "warn" lines are fine. Do **not** run `npm audit fix --force`.
3. Install and build the screens:

   ```
   cd C:\testDeck2.0\client
   npm install
   npm run build
   ```

   At the end you should see `built in ...`.

## 9. Step G: start TestDeck

1. In PowerShell:

   ```
   cd C:\testDeck2.0\server
   npm start
   ```

2. Wait for a line like this:

   ```
   API on http://localhost:4000
   ```

   The first start also creates all the tables. You will see lines such as `Applied 001_init.sql` and `Applied 002_v14.sql`.
3. Open your browser and go to **<http://localhost:4000>**.

**Optional: add sample data.** Open a second PowerShell window:

```
cd C:\testDeck2.0\server
npm run seed
```

This adds a few example test cases so you can try the app.

## 10. Step H: first login

1. On the login page enter:
   - User id: `admin`
   - Password: `Admin@123`
2. TestDeck asks you to **choose a new password**. Do it. (At least 8 characters.)
3. You are in. Go to **Settings** to set everything up (see section 12).

If you forget the admin password, stop TestDeck (Ctrl+C) and run:

```
cd C:\testDeck2.0\server
npm run reset-admin
```

The password goes back to `Admin@123` and you must change it again.

## 11. Every day: start and stop

- **Start:** open PowerShell, then

  ```
  cd C:\testDeck2.0\server
  npm start
  ```

  Keep this window open while people use TestDeck.
- **Stop:** click the window and press **Ctrl + C**.
- **Open the app:** <http://localhost:4000>
- **Let other people in your office use it:** see section 17 first. Then in `server\.env` set `HOST=0.0.0.0`, restart, and people open `http://YOUR-COMPUTER-NAME:4000`. Windows may ask to allow the connection through the firewall.

## 12. Setting up the app (admin)

Click **Settings** (top bar). The menu is on the left, and appears only on the Settings pages. Only people with the Settings permission (the Admin role) can see it.

### 12.1 General

- **Company name**: shown in the top bar and on the login page.
- **Test case prefix** and **digits**: for example `TC-` and `4` gives `TC-0001`.
- **Snapshot time**: when the daily backup happens (24 hour clock, server time).

### 12.2 Customize (looks)

- Pick a **colour theme**: Ocean, Forest, Sunset, Plum, Graphite or Midnight.
- Optionally change the **main colour**, the **top bar** style, **button colour / style / shape**, **font**, **text size**, **spacing** and **corners**.
- The whole app changes while you choose. Press **Save theme** to keep it for everybody. Leaving the page without saving undoes the preview.
- **Dark mode** is a personal switch (moon/sun at the top right). Each person picks for themselves.

### 12.3 Status colours

Choose the colour of statuses such as Pass, Fail, Draft.

### 12.4 Sign-in (LDAP / Active Directory)

You need these details from your IT team: the **server address**, a **search base**, and (best) a **service account**.

1. Open **Settings > Sign-in (LDAP / AD)**.
2. Fill in:
   - **Server address**: for example `ldaps://dc01.corp.local:636` (safest) or `ldap://dc01.corp.local:389`.
   - **Search base**: for example `DC=corp,DC=local`.
   - **Service account** (user name or DN) and its **password**: a normal read-only account, for example `svc-testdeck@corp.local`.
   - **Search filter**: leave the default. People can type either their short name (`jsmith`) or `jsmith@corp.local`.
   - *Alternative if you have no service account:* leave the service account empty and fill **user name pattern** such as `{user}@corp.local`.
   - **Role for new people**: new users get this role at their first sign-in. You can change roles later under **Users**.
3. Under **Test it**, type a real directory user and password, then press **Test connection**. You should see "Works".
4. Switch on **Allow sign-in with LDAP / Active Directory**, then **Save**.

Good to know:

- The local `admin` account always works, even if the directory is down.
- If the server uses a company-made certificate that the computer does not trust, either install the certificate on this computer, or switch off **Check the server certificate** (less safe).
- The passwords you type here are stored **encrypted** (see section 17).

### 12.5 Email alerts

TestDeck sends an e-mail when a test case becomes **Pass**, **Fail** or **Blocked**.

1. Open **Settings > Email alerts**.
2. Fill in:
   - **Send to**: one or more addresses, separated by commas.
   - **Sent from**: optional.
   - **Send when the result is**: tick the results you want.
   - **SMTP server, port, user name and password**: from your IT team. Common choices: port `587` (leave **SSL from the start** off) or port `465` (switch it on).
3. Switch on **Send an e-mail when a test case is completed**, then **Save**.
4. Press **Send test e-mail** to check it. (It uses the saved settings, so Save first.)
5. The table at the bottom shows what was sent, and any failure reason.

The e-mail goes out about 30 seconds after the status changes, so the tester can finish typing the actual result. (Change this with `MAIL_DELAY_SECONDS` in `.env`.)

### 12.6 Environments & devices

Manage the drop-down values for **Environment** (alpha, beta, gamma), **Operating system** (windows, mac, linux, android, ios) and **Device** (Samsung S24, iPhone 18 ...).

- Type a name and press **Add**.
- Click a name to rename it.
- Use the switch to hide a value without deleting it. A value that was already used can only be hidden, not deleted.

### 12.7 Users

- **Add user**: choose *Local* (you set a temporary password, the person must change it at the first sign-in) or *Company directory* (no password here).
- Company (LDAP) users are also created automatically when they sign in the first time.
- Change a person's **role**, switch them **off**, or **Reset password** (local users).
- You cannot change your own role or switch yourself off.
- After 5 wrong passwords in a row, that user name is locked for 5 minutes.

### 12.8 Roles

Choose a role from the **drop-down**. Only that role is shown. Change its name, landing page and permissions, and Save. Choose **Add a new role...** to create one.

| Role | Opens on | Typical use |
|---|---|---|
| Admin | Dashboard | Everything, including Settings |
| Create | Test Cases | Write test cases, create test runs |
| Manager | Dashboard | Create test runs, watch results |
| Execute | Test Runs | Run tests and record results |
| Read only | Test Runs | Look only |

### 12.9 Snapshots and Monitoring

- **Snapshots**: see the backup list and take one now. See section 15.
- **Monitoring**: live health numbers and the tests running right now. **Only admins** can open it.

## 13. Using the app

### 13.1 Test cases

1. Open **Test Cases**. The tree on the left shows application > module > sub module.
2. Click **+ Add New (pop-up)** to add a test case. The location is shown as `Module > Sub module`.
3. Fill the description, steps (each with an expected result and screenshots) and press **Save** or **Save and Add**.
4. Set the status to **Obsolete** instead of deleting a test case that was used in a run. Obsolete cases are skipped in new runs.
5. **Export Excel**, **Template** and **Import Excel** are at the top. Steps are written like this inside one cell:

   ```
   1. Open the login page
   2. Enter the user name
   ```

### 13.2 Test types and test suites (v1.5)

- Every test case can have a **Type**: *Regression* or *Smoke* (Settings > Environments & devices > Type lets an admin add more). Filter by type on the Test Cases page.
- **Test Suites** (new page in the side menu) group any number of test cases, for example one suite per functionality ("Login smoke", "Checkout regression").
- Two ways to make a suite:
  1. On **Test Cases**, use the filters (type, status, search, tree), tick rows or press **Select all N matching**, then **Create test suite**. The selection stays when you change pages.
  2. On **Test Suites**, press **+ New test suite** and pick cases with the same filters.
- Suites can be edited later (double-click a row). Deleting a suite never deletes test cases or past runs.

### 13.3 Create a test run (v1.5)

1. Start from **Test Runs > + New test run**, from a row in **Test Suites** (**Create test run**), or from **Test Cases** with rows ticked.
2. **Test suites** tab: tick one or more suites. **Test cases** tab: add single cases. Both can be used together; a case that is in two places is added once. Obsolete cases are skipped.
3. Enter a **name**. Suites show their test cases (**Show test cases**) so you can see what you are adding. People are assigned later, per test case (see 13.4).
4. Choose **Environment**, and tick **Operating systems** / **Devices**. If you tick more than one (for example Windows and Mac), TestDeck creates **one separate run per choice**, named like *Release 12 - windows* and *Release 12 - mac*, all for the same person.
5. Press **Create**.

**Who can execute?** Each test case in a run has one **Assign to** person. Only that person and admins can change its result; everyone else can view it. Unassigned test cases can be executed by anyone with the Execute permission.

### 13.4 Execute, complete, statistics and report (v1.5)

1. In **Test Runs**, pick a cycle on the left and press **Execute** on a test case. At the top of that window choose **Assign to**: one person from the users whose role has the *Execute* permission (nothing else about their permissions changes). The table shows who each test case is assigned to.
2. Type the actual result for each step and attach screenshots. Press **Start**, then **Pass**, **Fail** or **Blocked** (coloured buttons). Everything saves automatically.
3. **Execution time** runs from **Start** until the result is marked. Only roles with the *View execution time* permission see it.
4. **Complete test cycle** finishes only that cycle (view-only). **Complete test run** makes the run and all its cycles view-only; this cannot be undone.
5. Filter the list by **run status** and **cycle status** (Not Started / In Progress / Completed). The Dashboard has the same cycle filter and coloured "show results" buttons.
6. **Statistics** (opens in a pop-up window) and **Report (PDF)** (top of the run) show totals, pass rate, results by cycle / type / application, failed and blocked cases and, with the time permission, execution times. Only roles with *View statistics and reports* see these buttons (admin by default). The PDF is made by TestDeck itself; no extra package is needed.
7. If e-mail is switched on, the e-mail goes out after Pass / Fail / Blocked.

### 13.5 Permissions added in v1.5

| Permission | Meaning | Default |
|---|---|---|
| View statistics and reports | Statistics panel and the PDF report | Admin |
| View execution time | Time column, timer and time figures | Admin, and the new built-in role **Time Tracking** |

Give them to any role in Settings > Roles. Existing permissions are unchanged.

### 13.6 Your own colours, password and dark mode

- Click your name (top right) > **My appearance** to choose your own colours, fonts and sizes. This works for every role and only affects you. **Use company theme** undoes it.
- **Change password** is in the same menu (local users). The moon/sun icon switches dark and light.
- Lists have **rows per page** and page buttons. Pages load when you open them, and test cases are fetched a page at a time, so big lists stay fast.
- Questions and renames (for example renaming a module in the tree) use TestDeck's own dialog boxes, never the browser's pop-ups.

## 13A. What is new in v1.6

- **Windows login for SQL Server:** install *Microsoft ODBC Driver 17 (or 18) for SQL Server*, run `npm install` in `server` (it adds the optional `msnodesqlv8` package), and in `server\.env` set `MSSQL_AUTH=windows` (and `MSSQL_ODBC_DRIVER` if you use Driver 18). TestDeck then connects as the Windows account that starts it, so that account must exist as a login in SQL Server with rights on the `testdeck` database. `MSSQL_USER` / `MSSQL_PASSWORD` are ignored in this mode.
- **Projects and applications:** the tree is Project > Application > Module > Sub module. Use **+ Project** and the edit/bin icons. When you add an application, its short form is the first three characters and can be changed.
- **IDs:** a new test case gets `<prefix>-0001`; the prefix defaults to the application's short form and can be changed only while adding. Run IDs are `<project code>-R0001`, cycles `<run ID>-C1`; both can be edited with **Edit** (letters, digits, `.`, `_`, `-`).
- **Import steps:** in a test case, **Import steps...** opens a pop-up. Tick steps from any test case, reorder with the arrows, then add.
- **Assign to:** chosen when the run is created. Testers see only the runs, cycles and cases assigned to them.
- **Users:** one user can hold several roles (permissions are combined) and can be limited to all projects, chosen projects or chosen applications.
- **Forgot password:** needs SMTP under Settings > Email and an e-mail address on the user. A new password is e-mailed and must be changed at the next sign-in. The answer on screen is always the same.
- **Language:** choose it on the sign-in page or in the user menu. English, French, German, Spanish, Hindi, Portuguese, Italian, Japanese and Chinese are included; only the most visible labels are translated, the rest show in English. To add a language, copy `client/src/i18n/en.js`, translate it and register it in `index.js`.
- **Delete** now uses a bin button (it still deletes for good after a confirmation; there is no restore).

## 13B. What is new in v1.7

- **Projects:** a person with one project goes straight to it; with several, TestDeck asks which one first and the **Project** drop-down at the top changes it later (your choice is remembered). The project is no longer a row in the test case tree. Add, rename and delete projects in **Settings > Testing > Projects**; add applications with **+ Application** in the tree.
- **User access:** the project and application lists open as soon as you click the box.
- **Test case IDs** are always generated (`APP-0001`, from the application's short form); the prefix field is gone.
- **Test case statuses** are managed in **Settings > Testing > Environments** (Draft and Obsolete cannot be removed).
- **Colours only:** *My appearance* changes colours only; fonts, shapes and size are set by the administrator.
- **Language** is saved with your account and used on every browser you sign in from. Dark/light mode and colours are saved too.
- **Database login:** `MSSQL_AUTH=auto` (default) uses the SQL login when `MSSQL_USER` and `MSSQL_PASSWORD` are filled in and falls back to the Windows login (and the other way round). Set `sql` or `windows` to force one.
- **Migrations** drop and re-create the objects they create if a half-finished earlier run left them behind.
- **Demo users:** `npm run reset-admin` resets `admin` to `Admin@123` and adds `creator1` (Creator), `manager1` (Manager), `viewer1` (Read only) and the testers sadana, avinash, priya, rahul, meena. Password `Welcome@123`, changed at first sign-in.
- **Excel export** columns: TC ID, Description, Steps, Expected Result, Status, Application, Module Path (then Step Expected Results and Type, which import uses).
- **Bulk delete** (administrators only): tick test cases and press *Delete selected*. Cases used in a test run are skipped and reported.
- **Steps** are tighter, have borders, and the file upload sits at the right of each step (it is optional).
- Dialogs now take the focus when they open (this fixed *Import steps*), close with Esc, and have an X at the top right; the run view also has Close at the bottom.
- **Statistics** has Summary, Results by status and Breakdown sections (one table at a time).
- **Run and cycle ID** editing is a small window: it stops at 40 characters, refuses other characters and shows its message inside.
- **Accessibility:** skip link, page language, dialog focus handling, labelled fields. A full WCAG audit has not been done.

## 13C. What is new in v1.8

- **Duplicate names:** creating or renaming a project, application or module with a name that already exists shows "Application name already exists in this project" (or the module / project version). An application name only has to be unique inside its project.
- **Application is mandatory** for a test case (the field is marked * and the form will not save without it).
- **Add test case from the tree:** hover an application, module or sub-module and press the small "new file" button. The form opens with that Application and Module shown and not editable.
- **Labels:** the form now has separate *Application* and *Module / Sub-module* captions.
- **Steps:** the Action and Expected result boxes grow with the text. Attachments of a step sit on their own line under it, so several files no longer disturb the layout.
- **Attachments** can be added three ways: *Select a file*, drag and drop onto the box, or click the box and paste (Ctrl+V). Names show as the first 5 characters and an ellipsis (the full name appears on hover). Files other than images are downloaded so your computer opens them in the default app (a web page cannot start a program directly); images open in the browser.
- **Attachment file names** are stored as `<project code>-<application short form>-<ddmmyyyyhhmmss>.<extension>` (`-2`, `-3`... if several arrive in the same second). Files uploaded before v1.8 keep their names.
- **Bulk status:** tick test cases and choose *Set status...* > *Apply status*.
- **Test suites** accept only test cases with the status **Reviewed**; the server enforces it.
- **Grid:** the attachments column header is now **@** (and is hidden by default).

## 13D. What is new in v1.9

- **Log file:** the server writes everything (requests, sign-ins and failed sign-ins, settings changes, start-up, and every error with its exception and stack) to `server/logs/testdeck.log`. The file rotates at a set size (default 5 MB) and 10 files are kept (`testdeck.log`, `.1` ... `.9`). An admin changes both in **Settings > General > Log files**. `LOG_DIR` in `.env` moves the folder.
- **SQL Server without TCP/IP:** set `MSSQL_PROTOCOL=pipe` (Named Pipes) or `memory` (Shared Memory, same computer) in `server\.env`. Works with the Windows login and with a SQL login. It needs `msnodesqlv8` and the ODBC driver. For a named instance also set `MSSQL_INSTANCE`; use `MSSQL_PIPE` for a custom pipe name. In SQL Server Configuration Manager enable *Named Pipes* or *Shared Memory* for the instance.
- **Short names** of applications are unique inside a project. A new application gets the first three characters, with a number added if taken (ABC, ABC2). Migration 007 renumbers existing duplicates.
- **Reviewer role:** the new permission *Set test cases to Reviewed* (admin, manager and the new **Reviewer** role have it). Nobody else can set a test case to Reviewed, in the form, in bulk or in an Excel import. Test suites accept only Reviewed test cases.
- **Requirement ID** (optional, free text) on test suites; **User story link** (optional, Jira or other, http/https) on test cases with an *Open link* button.
- **Bulk result status:** in a test cycle, tick test cases and choose a result (Pass, Fail ...). Locked results and ones assigned to someone else are skipped and counted.
- **Test cases grid:** the attachments column header is a paper-clip symbol; the *More* pop-up closes when you click anywhere outside it or press Esc.
- **Accessibility:** the page title names the page, image thumbnails carry the file name as alt text, and Tab now moves through every control in a dialog, including file pickers, and wraps around.
- Already in v1.8: duplicate application and module errors, attachments (select, drag and drop, paste), file names, growing step boxes, mandatory application, add test case from the tree.

## 13E. What is new in v2.0

- **Test suites:** open a suite and the new *Test cases in this suite* list lets you tick cases and set their status in one go (only a reviewer can set Reviewed). Cases already in a suite may change status; only newly added cases must be Reviewed.
- **Status lists:** *Settings > Testing > Environments* now has two lists you can add to and remove from: test case statuses and test result statuses (Pass, Fail ...). The statuses TestDeck relies on (Draft, Reviewed, Obsolete; Not Run, Running, Pass, Fail, Blocked) are fixed. A status that is in use cannot be removed. Extra result statuses can be chosen in the bulk result menu of a cycle and count as Not Run in the statistics.
- **Languages:** the labels added in v1.7 to v1.9 are translated too (French, German, Spanish, Hindi, Portuguese, Italian, Japanese, Chinese). Not every label is translated; the rest shows in English.

## 14. Upgrading from an older version

- **From v1.9:** extract v2.0 to a new folder, copy `server\.env` and `server\.secret`, restart. No new migration.
- **From v1.8:** extract v1.9 to a new folder, copy `server\.env` and `server\.secret`, restart. Migration `007_v19.sql` is applied automatically.
- **From v1.7:** extract v1.8 to a new folder, copy `server\.env` and `server\.secret`, restart. No new migration.
- **From v1.6:** extract v1.7 to a new folder, copy `server\.env` and `server\.secret`, run Steps F and G. Migration `006_v17.sql` adds a language column.
- **From v1.5:** extract v1.6 to a new folder, copy your old `server\.env` and `server\.secret` into its `server` folder, run Steps F and G. Migration `005_v16.sql` moves your applications into a "Default project" and keeps existing test case IDs. The `tc_prefix` general setting is no longer used for new IDs.
- **From v1.4:** extract v1.6 to a new folder, copy your old `server\.env` (and `server\.secret` if present) into the new `server` folder, run Steps F and G. TestDeck applies `003_v15.sql` and `004_result_assignee.sql` by itself and keeps your data. Cycles that were already finished stay completed. Old runs have no assignee, so anyone with the Execute permission can still use them.
  - To get sample testers for the "Assign to" list, run `npm run seed` in the `server` folder. It adds the users **sadana, avinash, priya, rahul, meena** (role Execute, password `Welcome@123`, changed at first login). They are dummy values; delete or replace them in Settings > Users.

- **From v1.3:** extract v1.4 to a new folder, copy your old `server\.env` into the new `server` folder, run Steps F and G. TestDeck updates the database by itself (`002_v14.sql`) and keeps your data.
  - Old v1.3 users had no password. Set one for each (Settings > Users > Reset password).
  - The old "Sprints" role is now named "Test Runs". The words "sprint" became "test run" everywhere on screen.
- **From v0.x (PostgreSQL):** the data is not carried over. Start fresh, or ask a developer to move it.

## 15. Backups (snapshots)

- Every day at the **snapshot time**, TestDeck asks SQL Server to write a backup file. Files older than 7 days are deleted.
- The folder is set by `BACKUP_DIR` in `server\.env`. If it is empty, SQL Server's own backup folder is used.
- If you set a folder, it must exist and SQL Server must be allowed to write there:
  1. Right-click the folder, **Properties**, **Security**, **Edit**, **Add**.
  2. Type `NT SERVICE\MSSQLSERVER` (for Express: `NT SERVICE\MSSQL$SQLEXPRESS`), press **Check Names**, then OK.
  3. Tick **Modify**, press OK.
- Also copy the folder `server\uploads` (screenshots) and the file `server\.secret` somewhere safe from time to time.

## 16. Troubleshooting

| What you see | What to do |
|---|---|
| `'node' is not recognized` | Close PowerShell and open a new one. If it still fails, install Node.js again (step A). |
| `Cannot start: wrong user name or password` | `MSSQL_USER` / `MSSQL_PASSWORD` in `server\.env` is wrong. Check step C1. |
| `Cannot start: SQL Server is not reachable` | TCP/IP is off, SQL Server is stopped, or the port is wrong. Do steps C2 to C4. |
| `Cannot find module` or a package error | You are in the wrong folder, or `npm install` did not finish. Run it again in `server`. |
| Blank page or "Cannot reach the server" | `npm start` is not running, or you forgot `npm run build` in `client`. |
| `address already in use` | Another program uses port 4000. Change `PORT=4001` in `.env`, or stop the other program. |
| Login says "Wrong user id or password" | Check capital letters. User ids are not case sensitive, passwords are. Use `npm run reset-admin` for `admin`. |
| "Too many wrong attempts" | Wait 5 minutes. Restarting TestDeck also clears it. |
| LDAP "Could not talk to the directory server" | Wrong server address or port, firewall, or certificate problem. Try **Test connection**. |
| LDAP works but a person is "not accepted" | Wrong password, or the search base / filter does not contain that person. |
| E-mail test fails | Check server, port and the SSL switch. Look at the reason in the **Recent e-mails** table. |
| No e-mail after Pass | E-mail is switched off, the result type is not ticked, or wait 30 seconds. Check the table. |
| Snapshot failed | SQL Server cannot write to the backup folder. See section 15. |
| SSMS error 26 or "SSPI context" | Connect to `127.0.0.1,1433`, choose **SQL Server Authentication**, user `sa`. |
| "WMI access denied" in Configuration Manager | Run it as administrator. |
| You changed the theme but the page looks old | Press **Ctrl + F5**. |

To see more details, look at the PowerShell window where `npm start` runs. Errors are printed there.

## 17. Security notes

- By default only **this computer** can open TestDeck (`HOST=127.0.0.1`). If you open it to the network, put it behind HTTPS (for example IIS or nginx) and set `COOKIE_SECURE=true` in `.env`. Passwords travel in clear text over plain `http`.
- Passwords of local users are stored as salted hashes. LDAP passwords are never stored.
- The service-account and e-mail passwords you type in Settings are stored **encrypted** with the key in `server\.secret` (or `APP_SECRET` in `.env`). Back that file up. If it is lost, enter those two passwords again.
- Sessions last 12 hours. The login cookie cannot be read by scripts.
- Do not share the `sa` password. For a real server, create a dedicated SQL login for TestDeck.

## 18. Folder map (for the curious)

```
testDeck2.0
  README.md          this guide
  db/migrations      database changes, applied automatically (001_init, 002_v14)
  db/seed.sql        sample data
  server/.env        your settings (you create it)
  server/src         the server code (Express)
  server/uploads     screenshots and attachments (created automatically)
  client/src         the screens (React + Tailwind)
  client/src/i18n    all the words on screen (en.js)
```

Commands at a glance (all in `C:\testDeck2.0\server` unless noted):

| Command | What it does |
|---|---|
| `npm install` | Installs the server parts (once) |
| `npm start` | Starts TestDeck |
| `npm run seed` | Adds sample data |
| `npm run reset-admin` | Resets the admin password |
| `npm run dev` | Starts with auto-restart (developers) |
| `npm run build` (in `client`) | Builds the screens. Run again after changing code |
| `npm run dev` (in `client`) | Developer mode on http://localhost:5173 |

Licence: see `LICENSE`.
