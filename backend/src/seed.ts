import bcrypt from 'bcryptjs';
import { pool, runMigrations, withTransaction } from './db.js';

async function seedCorePortal() {
  await runMigrations();

  const adminHash = await bcrypt.hash(process.env.ADMIN_SEED_PASSWORD || 'Admin@1234', 10);
  const studentHash = await bcrypt.hash('Student@123', 10);

  await withTransaction(async (client) => {
    // 1. Default Admin & Demo Student
    await client.query(
      `INSERT INTO users (mobile, student_code, email, password_hash, role, preferred_lang, must_change_password)
       VALUES ($1, NULL, 'admin@swadhar.local', $2, 'admin', 'mr', FALSE)
       ON CONFLICT (mobile) DO NOTHING`,
      ['9999999999', adminHash]
    );

    const demoStudentRes = await client.query<{ id: number }>(
      `INSERT INTO users (mobile, student_code, email, password_hash, role, preferred_lang, must_change_password)
       VALUES ($1, 'SW2025001', 'rahul.kamble@example.com', $2, 'student', 'mr', FALSE)
       ON CONFLICT (mobile) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      ['9876543210', studentHash]
    );
    const demoStudentId = demoStudentRes.rows[0].id;

    await client.query(
      `INSERT INTO student_profiles (
         user_id, full_name_mr, full_name_en, category, dob, gender, alt_phone,
         address_mr, address_en, college_name_mr, college_name_en, course_name,
         current_academic_year, application_status, docs_status_json, bank_name, ifsc_code, account_masked
       )
       VALUES (
         $1, 'राहुल सुनील कांबळे', 'Rahul Sunil Kamble', 'SC', '2004-05-14', 'Male', '9822001122',
         'शिवाजीनगर, पुणे - ४११००५', 'Shivajinagar, Pune - 411005',
         'शासकीय अभियांत्रिकी महाविद्यालय, पुणे', 'Government College of Engineering, Pune',
         'B.Tech Computer Engineering', '2025-26', 'approved',
         '{"caste":"verified","income":"verified","marksheet":"verified","bonafide":"verified","bank_passbook":"verified"}'::jsonb,
         'State Bank of India', 'SBIN0000454', 'XXXX4821'
       )
       ON CONFLICT (user_id) DO NOTHING`,
      [demoStudentId]
    );

    // 2. Seed 3 years x 10 transactions = 30 sample transactions for the demo student
    const existingTxns = await client.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM bank_transactions WHERE student_id = $1',
      [demoStudentId]
    );

    if ((existingTxns.rows[0]?.count ?? 0) === 0) {
      const years = ['2023-24', '2024-25', '2025-26'];
      const labels: Array<[string, string, number]> = [
        ['निवास व भोजन - हप्ता १', 'Hostel & Mess - Installment 1', 1500000],
        ['निवास व भोजन - हप्ता २', 'Hostel & Mess - Installment 2', 1500000],
        ['निर्वाह भत्ता - तिमाही १', 'Maintenance Allowance - Q1', 600000],
        ['निर्वाह भत्ता - तिमाही २', 'Maintenance Allowance - Q2', 600000],
        ['शैक्षणिक साहित्य अनुदान', 'Educational Material Grant', 500000],
        ['निर्वाह भत्ता - तिमाही ३', 'Maintenance Allowance - Q3', 600000],
        ['निर्वाह भत्ता - तिमाही ४', 'Maintenance Allowance - Q4', 600000],
        ['वैद्यकीय व इतर सहाय्य', 'Medical & Miscellaneous Support', 250000],
        ['निवास पूरक हप्ता', 'Hostel Supplementary Tranche', 450000],
        ['अंतिम समायोजन हप्ता', 'Final Settlement Tranche', 300000],
      ];

      for (let y = 0; y < years.length; y++) {
        const year = years[y];
        const startCalYear = Number(year.slice(0, 4));
        for (let t = 0; t < labels.length; t++) {
          const [mr, en, amountPaise] = labels[t];
          const month = ((t + 6) % 12) + 1;
          const calYear = month >= 7 ? startCalYear : startCalYear + 1;
          const dateStr = `${calYear}-${String(month).padStart(2, '0')}-${String(10 + t).padStart(2, '0')}`;
          const status = y === 2 && t === 9 ? 'pending' : 'credited';
          const disbursed = status === 'credited' ? amountPaise : 0;

          await client.query(
            `INSERT INTO bank_transactions (
               student_id, academic_year, installment_label_mr, installment_label_en, txn_type,
               sanctioned_paise, disbursed_paise, txn_date, utr_no, bank_name, account_masked, status, remarks_mr, remarks_en
             ) VALUES ($1,$2,$3,$4,'credit',$5,$6,$7,$8,'State Bank of India','XXXX4821',$9,$10,$11)
             ON CONFLICT (utr_no) DO NOTHING`,
            [
              demoStudentId,
              year,
              mr,
              en,
              amountPaise,
              disbursed,
              dateStr,
              `UTR${year.replace('-', '')}DEMO${String(t + 1).padStart(2, '0')}`,
              status,
              status === 'credited' ? 'DBT द्वारे बँक खात्यात वर्ग' : 'प्रक्रियेत आहे',
              status === 'credited' ? 'Credited via DBT to bank account' : 'Under processing',
            ]
          );
        }
      }
    }

    // 3. Portal Sections (Marathi + English)
    const sections = [
      {
        key: 'topbar',
        titleMr: 'सामाजिक न्याय व विशेष सहाय्य विभाग | विद्यार्थी माहिती व मार्गदर्शन',
        titleEn: 'Social Justice & Special Assistance Dept. | Student Info & Guidance',
        subtitleMr: '',
        subtitleEn: '',
        bodyMr: 'स्वाधार विद्यार्थी सेवा पोर्टल',
        bodyEn: 'Swadhar Student Service Portal',
        noteMr: '',
        noteEn: '',
      },
      {
        key: 'hero',
        titleMr: 'स्वाधार विद्यार्थी सेवा पोर्टल',
        titleEn: 'Swadhar Student Service Portal',
        subtitleMr: 'भारतरत्न डॉ. बाबासाहेब आंबेडकर स्वाधार योजना',
        subtitleEn: 'Bharatratna Dr. Babasaheb Ambedkar Swadhar Scheme',
        bodyMr: 'योजनेची माहिती • पात्रता • प्रश्नोत्तरे • शासन निर्णय • विद्यार्थी बँक व्यवहार सेवा',
        bodyEn: 'Scheme Info • Eligibility • FAQs • Govt. Resolutions • Student Bank Ledger',
        noteMr: '',
        noteEn: '',
      },
      {
        key: 'welcome',
        titleMr: 'स्वाधार योजना माहिती केंद्रात आपले स्वागत आहे',
        titleEn: 'Welcome to the Swadhar Scheme Information Center',
        subtitleMr: '',
        subtitleEn: '',
        bodyMr:
          'स्वाधार योजनेविषयी सूचना, प्राथमिक पात्रता निकष, वारंवार विचारले जाणारे प्रश्न, शासन निर्णय आणि नोंदणीकृत विद्यार्थ्यांचे मागील ३ वर्षांचे बँक व्यवहार येथे उपलब्ध करून देण्यात आले आहेत.',
        bodyEn:
          'Notices, preliminary eligibility checks, FAQs, Government Resolutions, and 3-year bank transaction ledgers for registered Swadhar students are available here.',
        noteMr:
          'अधिकृत पात्रता व लाभासाठी संबंधित शासन निर्णय आणि विभागाच्या अद्ययावत सूचनाच अंतिम मानाव्यात.',
        noteEn:
          'For official eligibility and benefits, relevant Government Resolutions and updated department notices are final.',
      },
      {
        key: 'footer',
        titleMr: 'स्वाधार विद्यार्थी सेवा पोर्टल',
        titleEn: 'Swadhar Student Service Portal',
        subtitleMr: '',
        subtitleEn: '',
        bodyMr:
          'ही माहिती व विद्यार्थी सेवा सुविधा आहे; अधिकृत शासकीय मंजुरी आदेशासाठी विभागीय कार्यालयाशी संपर्क साधावा.',
        bodyEn:
          'This is a student information & ledger portal; contact the department office for official sanction orders.',
        noteMr: '',
        noteEn: '',
      },
    ];

    for (const s of sections) {
      await client.query(
        `INSERT INTO portal_sections (section_key, title_mr, title_en, subtitle_mr, subtitle_en, body_mr, body_en, note_mr, note_en)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (section_key) DO NOTHING`,
        [s.key, s.titleMr, s.titleEn, s.subtitleMr, s.subtitleEn, s.bodyMr, s.bodyEn, s.noteMr, s.noteEn]
      );
    }

    // 4. Notices (from user's HTML prototype)
    const noticeCount = await client.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM notices');
    if ((noticeCount.rows[0]?.count ?? 0) === 0) {
      await client.query(`
        INSERT INTO notices (category_mr, category_en, title_mr, title_en, body_mr, body_en, is_pinned, is_active) VALUES
        ('माहितीपर सूचना', 'Advisory', 'अर्ज करण्यापूर्वी पात्रता निकष तपासा', 'Verify eligibility criteria before applying',
         'अर्ज सादर करण्यापूर्वी संबंधित शैक्षणिक वर्षासाठी लागू शासन निर्णय, पात्रता अटी आणि आवश्यक कागदपत्रांची यादी तपासावी.',
         'Before submitting your application, verify the applicable Government Resolution, eligibility terms, and required documents for the academic year.',
         TRUE, TRUE),
        ('विद्यार्थ्यांसाठी मार्गदर्शन', 'Student Guidance', 'कागदपत्रांमधील माहिती अचूक भरा', 'Ensure accuracy across submitted documents',
         'अर्जातील नाव, शैक्षणिक तपशील, बँक खाते व इतर माहिती कागदपत्रांशी जुळणारी असल्याची खात्री करावी.',
         'Ensure your name, academic records, bank account, and IFSC details match your official documents.',
         TRUE, TRUE),
        ('सामान्य सूचना', 'General Notice', 'स्वाधार योजनेच्या अर्जासंबंधी सूचना', 'Swadhar scheme application timeline notice',
         'अर्जाची मुदत, पोर्टलवरील उपलब्धता आणि आवश्यक कार्यवाही याबाबत अधिकृत विभागीय सूचनांचे पालन करावे.',
         'Follow official department schedules for application deadlines, portal availability, and verification steps.',
         FALSE, TRUE),
        ('कागदपत्रे', 'Documents', 'आवश्यक कागदपत्रे तयार ठेवा', 'Keep required documents updated',
         'जात प्रमाणपत्र, उत्पन्न प्रमाणपत्र, मागील परीक्षेची गुणपत्रिका, प्रवेशाचा पुरावा व बँक पासबुक अद्ययावत ठेवावे.',
         'Keep your caste certificate, income certificate, previous marksheet, admission proof, and Aadhaar-seeded bank passbook ready.',
         FALSE, TRUE)
      `);
    }

    // 5. FAQs (from user's HTML prototype)
    const faqCount = await client.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM faqs');
    if ((faqCount.rows[0]?.count ?? 0) === 0) {
      await client.query(`
        INSERT INTO faqs (question_mr, question_en, answer_mr, answer_en, sort_order, is_active) VALUES
        ('१. स्वाधार योजना म्हणजे काय?', '1. What is the Swadhar Scheme?',
         'अनुसूचित जाती व नवबौद्ध प्रवर्गातील पात्र विद्यार्थ्यांना शासकीय वसतिगृहात प्रवेश न मिळाल्यास भोजन, निवास व शैक्षणिक खर्चासाठी आर्थिक सहाय्य देण्याच्या उद्देशाने ही योजना राबविली जाते.',
         'Swadhar provides financial assistance for lodging, boarding, and educational expenses to eligible SC and Neo-Buddhist students who could not secure admission in a government hostel.',
         1, TRUE),
        ('२. स्वाधार योजनेसाठी शासकीय वसतिगृहात अर्ज करणे आवश्यक आहे का?', '2. Is applying to a government hostel mandatory first?',
         'लागू प्रक्रियेनुसार नवीन विद्यार्थ्यांनी प्रथम शासकीय वसतिगृह प्रवेशासाठी अर्ज करणे अपेक्षित आहे. जागेअभावी प्रवेश न मिळाल्यास इतर अटींच्या अधीन राहून स्वाधार लाभाचा विचार होऊ शकतो.',
         'As per procedure, new students are expected to apply for a government hostel first. If admission is unavailable due to lack of capacity, Swadhar eligibility is considered subject to rules.',
         2, TRUE),
        ('३. ATKT असलेल्या विद्यार्थ्यांना लाभ मिळतो का?', '3. Are students with ATKT eligible?',
         'ATKT बाबत पात्रता संबंधित शैक्षणिक वर्षासाठी लागू शासन निर्णय व नियमांनुसार तपासली जाते. विद्यार्थ्याने निकाल व शैक्षणिक प्रगतीची कागदपत्रे सादर करावीत.',
         'Eligibility for ATKT cases is checked per the Government Resolution applicable for that academic year. Students must submit updated marksheets and academic progress proof.',
         3, TRUE),
        ('४. मागील परीक्षेत किमान किती गुण आवश्यक आहेत?', '4. What minimum marks are required in the previous exam?',
         'सर्वसाधारणपणे ५० टक्के गुणांचा निकष लागू आहे. प्रत्यक्ष पात्रता व दिव्यांग विद्यार्थ्यांसाठीच्या तरतुदी संबंधित शासन निर्णयानुसार तपासाव्यात.',
         'Generally a 50% minimum mark criterion applies. Exact rules and relaxations for PwD students should be verified against the active Government Resolution.',
         4, TRUE),
        ('५. योजनेचा लाभ किती हप्त्यांमध्ये दिला जातो?', '5. In how many installments is the benefit disbursed?',
         'योजनेचा लाभ साधारणतः शैक्षणिक वर्षात टप्प्याटप्प्याने (निवास, भोजन, निर्वाह भत्ता व साहित्य अनुदान) थेट बँक खात्यात (DBT) वितरित केला जातो.',
         'Benefits are generally disbursed in installments across the academic year (hostel, mess, maintenance, and study grants) via DBT directly to the student bank account.',
         5, TRUE),
        ('६. अर्जाची स्थिती किंवा बँक व्यवहार कसे तपासावे?', '6. How can I check my application status or bank transactions?',
         'विद्यार्थी आपल्या नोंदणीकृत मोबाईल क्रमांक व पासवर्डद्वारे "फक्त माझी माहिती" विभागात लॉगिन करून मागील ३ वर्षांचे सर्व बँक व्यवहार तपासू शकतात.',
         'Students can log in under "My Information" using their registered mobile number and password to view their profile and past 3 years of bank transactions.',
         6, TRUE)
      `);
    }

    // 6. Government Resolutions
    const grCount = await client.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM government_resolutions');
    if ((grCount.rows[0]?.count ?? 0) === 0) {
      await client.query(`
        INSERT INTO government_resolutions (title_mr, title_en, gr_number, gr_date, description_mr, description_en, tag_mr, tag_en, is_active) VALUES
        ('स्वाधार योजना – मूळ शासन निर्णय', 'Swadhar Scheme – Original Government Resolution', 'BCH-2016/GR-01', '2017-01-06',
         'अधिकृत PDF Admin पॅनेलमधून अपलोड करता येईल.', 'Official PDF can be uploaded from the Admin Panel.', 'लिंक प्रलंबित', 'PDF Pending', TRUE),
        ('स्वाधार योजना – सुधारित शासन निर्णय', 'Swadhar Scheme – Revised Government Resolution', 'BCH-2023/GR-14', '2023-07-18',
         'सुधारित तरतुदींचा दस्तऐवज येथे जोडता येईल.', 'Revised provisions document can be attached here.', 'लिंक प्रलंबित', 'PDF Pending', TRUE),
        ('अर्ज प्रक्रिया व मार्गदर्शक सूचना', 'Application Process & Guidelines', 'SWD-2025/GUIDE', '2025-06-15',
         'अधिकृत मार्गदर्शक सूचना PDF Admin पॅनेलद्वारे अपलोड करा.', 'Upload official guidelines PDF via Admin Panel.', 'लिंक प्रलंबित', 'PDF Pending', TRUE)
      `);
    }
  });
}

async function seedScaleBenchmark() {
  console.log('Generating 10,000 students and 300,000 transactions...');
  const passwordHash = await bcrypt.hash('Student@123', 6);
  const batchSize = 500;

  for (let start = 2; start <= 10000; start += batchSize) {
    const end = Math.min(10000, start + batchSize - 1);
    const values: unknown[] = [];
    const placeholders: string[] = [];

    for (let i = start; i <= end; i++) {
      const mobile = `90000${String(i).padStart(5, '0')}`;
      const code = `SW2025${String(i).padStart(5, '0')}`;
      const base = values.length;
      placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, 'student', 'mr', FALSE)`);
      values.push(mobile, code, passwordHash);
    }

    const insertedUsers = await pool.query<{ id: number; student_code: string }>(
      `INSERT INTO users (mobile, student_code, password_hash, role, preferred_lang, must_change_password)
       VALUES ${placeholders.join(',')}
       ON CONFLICT (mobile) DO NOTHING
       RETURNING id, student_code`,
      values
    );

    if (insertedUsers.rows.length === 0) continue;

    const profValues: unknown[] = [];
    const profPlaceholders: string[] = [];
    for (const u of insertedUsers.rows) {
      const base = profValues.length;
      profPlaceholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, 'SC', '2025-26', 'approved', 'State Bank of India', 'SBIN0000454', 'XXXX9000')`);
      profValues.push(u.id, `विद्यार्थी ${u.student_code}`, `Student ${u.student_code}`);
    }

    await pool.query(
      `INSERT INTO student_profiles (user_id, full_name_mr, full_name_en, category, current_academic_year, application_status, bank_name, ifsc_code, account_masked)
       VALUES ${profPlaceholders.join(',')}
       ON CONFLICT (user_id) DO NOTHING`,
      profValues
    );

    const txnValues: unknown[] = [];
    const txnPlaceholders: string[] = [];
    const years = ['2023-24', '2024-25', '2025-26'];
    for (const u of insertedUsers.rows) {
      for (let y = 0; y < 3; y++) {
        for (let t = 1; t <= 10; t++) {
          const base = txnValues.length;
          txnPlaceholders.push(
            `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, 'credit', 600000, 600000, $${base + 5}, $${base + 6}, 'credited')`
          );
          txnValues.push(
            u.id,
            years[y],
            `हप्ता ${t}`,
            `Installment ${t}`,
            `${2023 + y}-08-${String(t).padStart(2, '0')}`,
            `UTR-${u.student_code}-${y}-${t}`
          );
        }
      }
    }

    await pool.query(
      `INSERT INTO bank_transactions (student_id, academic_year, installment_label_mr, installment_label_en, txn_type, sanctioned_paise, disbursed_paise, txn_date, utr_no, status)
       VALUES ${txnPlaceholders.join(',')}
       ON CONFLICT (utr_no) DO NOTHING`,
      txnValues
    );

    console.log(`Seeded up to student ${end}/10000`);
  }
}

async function main() {
  await seedCorePortal();
  console.log('Core Swadhar portal seeded (Admin: 9999999999 / Admin@1234, Demo Student: 9876543210 / Student@123).');

  if (process.argv.includes('--scale')) {
    await seedScaleBenchmark();
  }
  await pool.end();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
