-- Swadhar Student Service Portal — Dummy Seed SQL for Neon Console SQL Editor
-- Safe to re-run (uses ON CONFLICT / NOT EXISTS checks).
-- Default Admin Login:   9999999999 / Admin@1234
-- Demo Student Logins:   9876543210..9876543214 / Student@123

BEGIN;

-- 1. Admin + 5 Demo Students
INSERT INTO users (mobile, student_code, email, password_hash, role, preferred_lang, must_change_password)
VALUES
  ('9999999999', NULL, 'admin@swadhar.local', '$2a$10$Bc25iV5CF3B/02IAcdQYRec6HI/x8lXN9HXLIiSkiqVETvLXad0Ha', 'admin', 'mr', FALSE),
  ('9876543210', 'SW2025001', 'rahul.kamble@example.com', '$2a$10$rQL6qjZB52NloLpH60oRvemhUVjsg/XpzVKCZxn6tcOiCfhbYDhM.', 'student', 'mr', FALSE),
  ('9876543211', 'SW2025002', 'sneha.gaikwad@example.com', '$2a$10$rQL6qjZB52NloLpH60oRvemhUVjsg/XpzVKCZxn6tcOiCfhbYDhM.', 'student', 'mr', FALSE),
  ('9876543212', 'SW2025003', 'amit.bhalerao@example.com', '$2a$10$rQL6qjZB52NloLpH60oRvemhUVjsg/XpzVKCZxn6tcOiCfhbYDhM.', 'student', 'en', FALSE),
  ('9876543213', 'SW2025004', 'pooja.shinde@example.com', '$2a$10$rQL6qjZB52NloLpH60oRvemhUVjsg/XpzVKCZxn6tcOiCfhbYDhM.', 'student', 'mr', FALSE),
  ('9876543214', 'SW2025005', 'rohan.jadhav@example.com', '$2a$10$rQL6qjZB52NloLpH60oRvemhUVjsg/XpzVKCZxn6tcOiCfhbYDhM.', 'student', 'mr', FALSE)
ON CONFLICT (mobile) DO NOTHING;

-- 2. Student Profiles
INSERT INTO student_profiles (
  user_id, full_name_mr, full_name_en, category, dob, gender, alt_phone,
  address_mr, address_en, college_name_mr, college_name_en, course_name,
  current_academic_year, application_status, docs_status_json, bank_name, ifsc_code, account_masked
)
SELECT
  u.id,
  v.full_name_mr,
  v.full_name_en,
  v.category,
  v.dob::date,
  v.gender,
  v.alt_phone,
  v.address_mr,
  v.address_en,
  v.college_name_mr,
  v.college_name_en,
  v.course_name,
  '2025-26',
  v.application_status,
  v.docs_status_json::jsonb,
  v.bank_name,
  v.ifsc_code,
  v.account_masked
FROM users u
JOIN (
  VALUES
    ('SW2025001', 'राहुल सुनील कांबळे', 'Rahul Sunil Kamble', 'SC', '2004-05-14', 'Male', '9822001122',
     'शिवाजीनगर, पुणे - ४११००५', 'Shivajinagar, Pune - 411005',
     'शासकीय अभियांत्रिकी महाविद्यालय, पुणे', 'Government College of Engineering, Pune',
     'B.Tech Computer Engineering', 'approved',
     '{"caste":"verified","income":"verified","marksheet":"verified","bonafide":"verified","bank_passbook":"verified"}',
     'State Bank of India', 'SBIN0000454', 'XXXX4821'),
    ('SW2025002', 'स्नेहा प्रकाश गायकवाड', 'Sneha Prakash Gaikwad', 'NB', '2005-02-20', 'Female', '9822001123',
     'दादर पश्चिम, मुंबई - ४०००२८', 'Dadar West, Mumbai - 400028',
     'व्हीजेटीआय, मुंबई', 'VJTI, Mumbai',
     'B.Tech Information Technology', 'approved',
     '{"caste":"verified","income":"verified","marksheet":"verified","bonafide":"verified","bank_passbook":"verified"}',
     'Bank of Maharashtra', 'MAHB0000102', 'XXXX7319'),
    ('SW2025003', 'अमित संजय भालेराव', 'Amit Sanjay Bhalerao', 'SC', '2003-11-08', 'Male', '9822001124',
     'सिडको, छत्रपती संभाजीनगर - ४३१००३', 'CIDCO, Chhatrapati Sambhajinagar - 431003',
     'डॉ. बाबासाहेब आंबेडकर मराठवाडा विद्यापीठ', 'Dr. Babasaheb Ambedkar Marathwada University',
     'M.Sc. Physics', 'under_review',
     '{"caste":"verified","income":"verified","marksheet":"pending","bonafide":"verified","bank_passbook":"verified"}',
     'Union Bank of India', 'UBIN0531201', 'XXXX2045'),
    ('SW2025004', 'पूजा रमेश शिंदे', 'Pooja Ramesh Shinde', 'SC', '2004-08-19', 'Female', '9822001125',
     'सीताबर्डी, नागपूर - ४४००१२', 'Sitabuldi, Nagpur - 440012',
     'शासकीय वैद्यकीय महाविद्यालय, नागपूर', 'Government Medical College, Nagpur',
     'MBBS', 'approved',
     '{"caste":"verified","income":"verified","marksheet":"verified","bonafide":"verified","bank_passbook":"verified"}',
     'Bank of India', 'BKID0008701', 'XXXX6192'),
    ('SW2025005', 'रोहन विजय जाधव', 'Rohan Vijay Jadhav', 'NB', '2005-01-30', 'Male', '9822001126',
     'राजारामपुरी, कोल्हापूर - ४१६००८', 'Rajarampuri, Kolhapur - 416008',
     'शिवाजी विद्यापीठ, कोल्हापूर', 'Shivaji University, Kolhapur',
     'B.Com Honors', 'pending',
     '{"caste":"verified","income":"pending","marksheet":"verified","bonafide":"pending","bank_passbook":"verified"}',
     'Canara Bank', 'CNRB0002104', 'XXXX3387')
) AS v(
  student_code, full_name_mr, full_name_en, category, dob, gender, alt_phone,
  address_mr, address_en, college_name_mr, college_name_en, course_name,
  application_status, docs_status_json, bank_name, ifsc_code, account_masked
) ON u.student_code = v.student_code
ON CONFLICT (user_id) DO NOTHING;

-- 3. Past 3 Years x 10 Bank Transactions per Demo Student (150 rows total)
INSERT INTO bank_transactions (
  student_id, academic_year, installment_label_mr, installment_label_en, txn_type,
  sanctioned_paise, disbursed_paise, txn_date, utr_no, bank_name, account_masked,
  status, remarks_mr, remarks_en
)
SELECT
  u.id,
  yr.academic_year,
  lbl.label_mr,
  lbl.label_en,
  'credit',
  lbl.amount_paise,
  CASE WHEN yr.academic_year = '2025-26' AND lbl.idx = 10 THEN 0 ELSE lbl.amount_paise END,
  MAKE_DATE(
    CASE WHEN lbl.month_num >= 7 THEN yr.start_yr ELSE yr.start_yr + 1 END,
    lbl.month_num,
    10 + lbl.idx
  ),
  'UTR-' || u.student_code || '-' || REPLACE(yr.academic_year, '-', '') || '-' || LPAD(lbl.idx::text, 2, '0'),
  sp.bank_name,
  sp.account_masked,
  CASE WHEN yr.academic_year = '2025-26' AND lbl.idx = 10 THEN 'pending' ELSE 'credited' END,
  CASE WHEN yr.academic_year = '2025-26' AND lbl.idx = 10 THEN 'प्रक्रियेत आहे' ELSE 'DBT द्वारे बँक खात्यात वर्ग' END,
  CASE WHEN yr.academic_year = '2025-26' AND lbl.idx = 10 THEN 'Under processing' ELSE 'Credited via DBT to bank account' END
FROM users u
JOIN student_profiles sp ON sp.user_id = u.id
CROSS JOIN (
  VALUES
    ('2023-24', 2023),
    ('2024-25', 2024),
    ('2025-26', 2025)
) AS yr(academic_year, start_yr)
CROSS JOIN (
  VALUES
    (1,  7,  'निवास व भोजन - हप्ता १',   'Hostel & Mess - Installment 1',     1500000),
    (2,  8,  'निवास व भोजन - हप्ता २',   'Hostel & Mess - Installment 2',     1500000),
    (3,  9,  'निर्वाह भत्ता - तिमाही १',  'Maintenance Allowance - Q1',         600000),
    (4,  10, 'निर्वाह भत्ता - तिमाही २',  'Maintenance Allowance - Q2',         600000),
    (5,  11, 'शैक्षणिक साहित्य अनुदान',  'Educational Material Grant',         500000),
    (6,  12, 'निर्वाह भत्ता - तिमाही ३',  'Maintenance Allowance - Q3',         600000),
    (7,  1,  'निर्वाह भत्ता - तिमाही ४',  'Maintenance Allowance - Q4',         600000),
    (8,  2,  'वैद्यकीय व इतर सहाय्य',    'Medical & Miscellaneous Support',    250000),
    (9,  3,  'निवास पूरक हप्ता',         'Hostel Supplementary Tranche',       450000),
    (10, 4,  'अंतिम समायोजन हप्ता',      'Final Settlement Tranche',           300000)
) AS lbl(idx, month_num, label_mr, label_en, amount_paise)
WHERE u.role = 'student'
ON CONFLICT (utr_no) DO NOTHING;

-- 4. Portal Sections (Dynamic/Static Bilingual CMS)
INSERT INTO portal_sections (section_key, title_mr, title_en, subtitle_mr, subtitle_en, body_mr, body_en, note_mr, note_en)
VALUES
  ('topbar',
   'सामाजिक न्याय व विशेष सहाय्य विभाग | विद्यार्थी माहिती व मार्गदर्शन',
   'Social Justice & Special Assistance Dept. | Student Info & Guidance',
   '', '',
   'स्वाधार मित्र',
   'Swadhar Mitra',
   '', ''),
  ('hero',
   'स्वाधार मित्र',
   'Swadhar Mitra',
   'भारतरत्न डॉ. बाबासाहेब आंबेडकर स्वाधार योजना',
   'Bharatratna Dr. Babasaheb Ambedkar Swadhar Scheme',
   'योजनेची माहिती • पात्रता • प्रश्नोत्तरे • शासन निर्णय • विद्यार्थी बँक व्यवहार सेवा',
   'Scheme Info • Eligibility • FAQs • Govt. Resolutions • Student Bank Ledger',
   '', ''),
  ('welcome',
   'स्वाधार योजना माहिती केंद्रात आपले स्वागत आहे',
   'Welcome to the Swadhar Scheme Information Center',
   '', '',
   'स्वाधार योजनेविषयी सूचना, प्राथमिक पात्रता निकष, वारंवार विचारले जाणारे प्रश्न, शासन निर्णय आणि नोंदणीकृत विद्यार्थ्यांचे मागील ३ वर्षांचे बँक व्यवहार येथे उपलब्ध करून देण्यात आले आहेत.',
   'Notices, preliminary eligibility checks, FAQs, Government Resolutions, and 3-year bank transaction ledgers for registered Swadhar students are available here.',
   'अधिकृत पात्रता व लाभासाठी संबंधित शासन निर्णय आणि विभागाच्या अद्ययावत सूचनाच अंतिम मानाव्यात.',
   'For official eligibility and benefits, relevant Government Resolutions and updated department notices are final.'),
  ('footer',
   'स्वाधार मित्र',
   'Swadhar Mitra',
   '', '',
   'ही माहिती व विद्यार्थी सेवा सुविधा आहे; अधिकृत शासकीय मंजुरी आदेशासाठी विभागीय कार्यालयाशी संपर्क साधावा.',
   'This is a student information & ledger portal; contact the department office for official sanction orders.',
   '', '')
ON CONFLICT (section_key) DO NOTHING;

-- 5. Notices
INSERT INTO notices (category_mr, category_en, title_mr, title_en, body_mr, body_en, is_pinned, is_active)
SELECT v.category_mr, v.category_en, v.title_mr, v.title_en, v.body_mr, v.body_en, v.is_pinned, TRUE
FROM (
  VALUES
    ('माहितीपर सूचना', 'Advisory', 'अर्ज करण्यापूर्वी पात्रता निकष तपासा', 'Verify eligibility criteria before applying',
     'अर्ज सादर करण्यापूर्वी संबंधित शैक्षणिक वर्षासाठी लागू शासन निर्णय, पात्रता अटी आणि आवश्यक कागदपत्रांची यादी तपासावी.',
     'Before submitting your application, verify the applicable Government Resolution, eligibility terms, and required documents for the academic year.',
     TRUE),
    ('विद्यार्थ्यांसाठी मार्गदर्शन', 'Student Guidance', 'कागदपत्रांमधील माहिती अचूक भरा', 'Ensure accuracy across submitted documents',
     'अर्जातील नाव, शैक्षणिक तपशील, बँक खाते व इतर माहिती कागदपत्रांशी जुळणारी असल्याची खात्री करावी.',
     'Ensure your name, academic records, bank account, and IFSC details match your official documents.',
     TRUE),
    ('सामान्य सूचना', 'General Notice', 'स्वाधार योजनेच्या अर्जासंबंधी सूचना', 'Swadhar scheme application timeline notice',
     'अर्जाची मुदत, पोर्टलवरील उपलब्धता आणि आवश्यक कार्यवाही याबाबत अधिकृत विभागीय सूचनांचे पालन करावे.',
     'Follow official department schedules for application deadlines, portal availability, and verification steps.',
     FALSE),
    ('कागदपत्रे', 'Documents', 'आवश्यक कागदपत्रे तयार ठेवा', 'Keep required documents updated',
     'जात प्रमाणपत्र, उत्पन्न प्रमाणपत्र, मागील परीक्षेची गुणपत्रिका, प्रवेशाचा पुरावा व बँक पासबुक अद्ययावत ठेवावे.',
     'Keep your caste certificate, income certificate, previous marksheet, admission proof, and Aadhaar-seeded bank passbook ready.',
     FALSE)
) AS v(category_mr, category_en, title_mr, title_en, body_mr, body_en, is_pinned)
WHERE NOT EXISTS (SELECT 1 FROM notices WHERE title_en = v.title_en);

-- 6. FAQs
INSERT INTO faqs (question_mr, question_en, answer_mr, answer_en, sort_order, is_active)
SELECT v.question_mr, v.question_en, v.answer_mr, v.answer_en, v.sort_order, TRUE
FROM (
  VALUES
    ('१. स्वाधार योजना म्हणजे काय?', '1. What is the Swadhar Scheme?',
     'अनुसूचित जाती व नवबौद्ध प्रवर्गातील पात्र विद्यार्थ्यांना शासकीय वसतिगृहात प्रवेश न मिळाल्यास भोजन, निवास व शैक्षणिक खर्चासाठी आर्थिक सहाय्य देण्याच्या उद्देशाने ही योजना राबविली जाते.',
     'Swadhar provides financial assistance for lodging, boarding, and educational expenses to eligible SC and Neo-Buddhist students who could not secure admission in a government hostel.',
     1),
    ('२. स्वाधार योजनेसाठी शासकीय वसतिगृहात अर्ज करणे आवश्यक आहे का?', '2. Is applying to a government hostel mandatory first?',
     'लागू प्रक्रियेनुसार नवीन विद्यार्थ्यांनी प्रथम शासकीय वसतिगृह प्रवेशासाठी अर्ज करणे अपेक्षित आहे. जागेअभावी प्रवेश न मिळाल्यास इतर अटींच्या अधीन राहून स्वाधार लाभाचा विचार होऊ शकतो.',
     'As per procedure, new students are expected to apply for a government hostel first. If admission is unavailable due to lack of capacity, Swadhar eligibility is considered subject to rules.',
     2),
    ('३. ATKT असलेल्या विद्यार्थ्यांना लाभ मिळतो का?', '3. Are students with ATKT eligible?',
     'ATKT बाबत पात्रता संबंधित शैक्षणिक वर्षासाठी लागू शासन निर्णय व नियमांनुसार तपासली जाते. विद्यार्थ्याने निकाल व शैक्षणिक प्रगतीची कागदपत्रे सादर करावीत.',
     'Eligibility for ATKT cases is checked per the Government Resolution applicable for that academic year. Students must submit updated marksheets and academic progress proof.',
     3),
    ('४. मागील परीक्षेत किमान किती गुण आवश्यक आहेत?', '4. What minimum marks are required in the previous exam?',
     'सर्वसाधारणपणे ५० टक्के गुणांचा निकष लागू आहे. प्रत्यक्ष पात्रता व दिव्यांग विद्यार्थ्यांसाठीच्या तरतुदी संबंधित शासन निर्णयानुसार तपासाव्यात.',
     'Generally a 50% minimum mark criterion applies. Exact rules and relaxations for PwD students should be verified against the active Government Resolution.',
     4),
    ('५. योजनेचा लाभ किती हप्त्यांमध्ये दिला जातो?', '5. In how many installments is the benefit disbursed?',
     'योजनेचा लाभ साधारणतः शैक्षणिक वर्षात टप्प्याटप्प्याने (निवास, भोजन, निर्वाह भत्ता व साहित्य अनुदान) थेट बँक खात्यात (DBT) वितरित केला जातो.',
     'Benefits are generally disbursed in installments across the academic year (hostel, mess, maintenance, and study grants) via DBT directly to the student bank account.',
     5),
    ('६. अर्जाची स्थिती किंवा बँक व्यवहार कसे तपासावे?', '6. How can I check my application status or bank transactions?',
     'विद्यार्थी आपल्या नोंदणीकृत मोबाईल क्रमांक व पासवर्डद्वारे "फक्त माझी माहिती" विभागात लॉगिन करून मागील ३ वर्षांचे सर्व बँक व्यवहार तपासू शकतात.',
     'Students can log in under "My Information" using their registered mobile number and password to view their profile and past 3 years of bank transactions.',
     6)
) AS v(question_mr, question_en, answer_mr, answer_en, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM faqs WHERE question_en = v.question_en);

-- 7. Government Resolutions (GR)
INSERT INTO government_resolutions (title_mr, title_en, gr_number, gr_date, description_mr, description_en, tag_mr, tag_en, is_active)
SELECT v.title_mr, v.title_en, v.gr_number, v.gr_date::date, v.description_mr, v.description_en, v.tag_mr, v.tag_en, TRUE
FROM (
  VALUES
    ('स्वाधार योजना – मूळ शासन निर्णय', 'Swadhar Scheme – Original Government Resolution', 'BCH-2016/GR-01', '2017-01-06',
     'अधिकृत Google Drive लिंक Admin पॅनेलमधून जोडता येईल.', 'Official Google Drive link can be added from the Admin Panel.', 'लिंक प्रलंबित', 'Link Pending'),
    ('स्वाधार योजना – सुधारित शासन निर्णय', 'Swadhar Scheme – Revised Government Resolution', 'BCH-2023/GR-14', '2023-07-18',
     'सुधारित तरतुदींची Google Drive लिंक येथे जोडता येईल.', 'Revised provisions Google Drive link can be attached here.', 'लिंक प्रलंबित', 'Link Pending'),
    ('अर्ज प्रक्रिया व मार्गदर्शक सूचना', 'Application Process & Guidelines', 'SWD-2025/GUIDE', '2025-06-15',
     'अधिकृत मार्गदर्शक सूचनांची Google Drive लिंक Admin पॅनेलद्वारे जोडा.', 'Add official guidelines Google Drive link via Admin Panel.', 'लिंक प्रलंबित', 'Link Pending')
) AS v(title_mr, title_en, gr_number, gr_date, description_mr, description_en, tag_mr, tag_en)
WHERE NOT EXISTS (SELECT 1 FROM government_resolutions WHERE gr_number = v.gr_number);

COMMIT;
