-- Fake test accounts (M0, Maaz). Real data comes from the Excel upload (M1).
-- Phone numbers start with 0000000 on purpose, so tapping Call never rings a real person.
-- Due dates are relative to today, so the queue always has something "due today" and "overdue".
-- Rule (manual 3.3): either person may append rows here; never delete the other's rows.

insert into public.accounts
  (account_no, customer_name, phone, phone2, branch, dealer_name, oms_status,
   installment_amount, remaining_balance, arrears, next_due_date, oms_comment)
values
  -- behind on payments (overdue)
  ('TEST-0001', 'Test Customer 01', '00000000001', null,          'Taxila', 'Test Dealer A', 'Active',  5000,  45000, 15000, current_date - 40, 'Fake account'),
  ('TEST-0002', 'Test Customer 02', '00000000002', '00000000102', 'Taxila', 'Test Dealer A', 'Active',  4000,  30000,  8000, current_date - 25, 'Fake account'),
  ('TEST-0003', 'Test Customer 03', '00000000003', null,          'Attock', 'Test Dealer B', 'Active',  6000,  60000,  6000, current_date - 10, 'Fake account'),
  ('TEST-0004', 'Test Customer 04', '00000000004', null,          'Attock', 'Test Dealer B', 'Active',  3500,  21000, 21000, current_date - 90, 'Fake account'),
  ('TEST-0005', 'Test Customer 05', '00000000005', null,          'Taxila', 'Test Dealer C', 'Active',  4500,  36000,  2000, current_date - 5,  'Fake account'),
  -- due today, not behind
  ('TEST-0006', 'Test Customer 06', '00000000006', null,          'Taxila', 'Test Dealer A', 'Active',  5000,  50000,     0, current_date,      'Fake account'),
  ('TEST-0007', 'Test Customer 07', '00000000007', null,          'Attock', 'Test Dealer C', 'Active',  3000,  18000,     0, current_date,      'Fake account'),
  -- caller 2's accounts
  ('TEST-0008', 'Test Customer 08', '00000000008', null,          'Taxila', 'Test Dealer B', 'Active',  5500,  55000, 11000, current_date - 30, 'Fake account'),
  ('TEST-0009', 'Test Customer 09', '00000000009', '00000000109', 'Attock', 'Test Dealer A', 'Active',  4000,  28000,  4000, current_date - 12, 'Fake account'),
  ('TEST-0010', 'Test Customer 10', '00000000010', null,          'Taxila', 'Test Dealer C', 'Active',  7000,  70000, 14000, current_date - 35, 'Fake account'),
  ('TEST-0011', 'Test Customer 11', '00000000011', null,          'Attock', 'Test Dealer B', 'Active',  2500,  10000,  7500, current_date - 60, 'Fake account'),
  ('TEST-0012', 'Test Customer 12', '00000000012', null,          'Taxila', 'Test Dealer A', 'Active',  5000,  40000,     0, current_date,      'Fake account'),
  -- not behind, due later (should NOT appear in the queue)
  ('TEST-0013', 'Test Customer 13', '00000000013', null,          'Taxila', 'Test Dealer C', 'Active',  4000,  32000,     0, current_date + 10, 'Fake account'),
  ('TEST-0014', 'Test Customer 14', '00000000014', null,          'Attock', 'Test Dealer A', 'Active',  3000,  24000,     0, current_date + 20, 'Fake account'),
  -- left unassigned on purpose
  ('TEST-0015', 'Test Customer 15', '00000000015', null,          'Taxila', 'Test Dealer B', 'Active',  6000,  48000,  6000, current_date - 15, 'Fake account')
on conflict (account_no) do nothing;