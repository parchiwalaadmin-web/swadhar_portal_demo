import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface CheckResult {
  warn: boolean;
  message: string;
}

export function EligibilityPage() {
  const { t } = useTranslation();
  const [category, setCategory] = useState('');
  const [hostel, setHostel] = useState('');
  const [marks, setMarks] = useState('');
  const [atkt, setAtkt] = useState('');
  const [income, setIncome] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!category || !hostel || !marks || !atkt || !income) {
      setResult({ warn: true, message: t('eligibility.msgMissing') });
      return;
    }
    if (category === 'other') {
      setResult({ warn: true, message: t('eligibility.msgOtherCategory') });
    } else if (hostel === 'admitted') {
      setResult({ warn: true, message: t('eligibility.msgAdmitted') });
    } else if (hostel === 'not-applied') {
      setResult({ warn: true, message: t('eligibility.msgNotApplied') });
    } else if (marks === 'below50') {
      setResult({ warn: true, message: t('eligibility.msgBelow50') });
    } else if (income === 'no') {
      setResult({ warn: true, message: t('eligibility.msgMissingDocs') });
    } else if (atkt === 'yes') {
      setResult({ warn: false, message: t('eligibility.msgAtkt') });
    } else {
      setResult({ warn: false, message: t('eligibility.msgEligible') });
    }
  };

  const handleReset = () => {
    setCategory('');
    setHostel('');
    setMarks('');
    setAtkt('');
    setIncome('');
    setResult(null);
  };

  return (
    <section aria-labelledby="eligibility-heading">
      <h2 id="eligibility-heading" className="section-title">
        {t('eligibility.title')}
      </h2>
      <div className="box">
        <p className="muted">{t('eligibility.disclaimer')}</p>
        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="elig-category">{t('eligibility.category')}</label>
            <select
              id="elig-category"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
            >
              <option value="">{t('eligibility.categoryPlaceholder')}</option>
              <option value="sc">{t('eligibility.catSc')}</option>
              <option value="nb">{t('eligibility.catNb')}</option>
              <option value="other">{t('eligibility.catOther')}</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="elig-hostel">{t('eligibility.hostel')}</label>
            <select
              id="elig-hostel"
              name="hostel"
              value={hostel}
              onChange={(e) => setHostel(e.target.value)}
              required
            >
              <option value="">{t('eligibility.hostelPlaceholder')}</option>
              <option value="no-space">{t('eligibility.hostelNoSpace')}</option>
              <option value="admitted">{t('eligibility.hostelAdmitted')}</option>
              <option value="not-applied">{t('eligibility.hostelNotApplied')}</option>
              <option value="other-reason">{t('eligibility.hostelOther')}</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="elig-marks">{t('eligibility.marks')}</label>
            <select
              id="elig-marks"
              name="marks"
              value={marks}
              onChange={(e) => setMarks(e.target.value)}
              required
            >
              <option value="">{t('eligibility.marksPlaceholder')}</option>
              <option value="50plus">{t('eligibility.marks50Plus')}</option>
              <option value="below50">{t('eligibility.marksBelow50')}</option>
              <option value="notknown">{t('eligibility.marksUnknown')}</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="elig-atkt">{t('eligibility.atkt')}</label>
            <select
              id="elig-atkt"
              name="atkt"
              value={atkt}
              onChange={(e) => setAtkt(e.target.value)}
              required
            >
              <option value="">{t('eligibility.atktPlaceholder')}</option>
              <option value="no">{t('eligibility.atktNo')}</option>
              <option value="yes">{t('eligibility.atktYes')}</option>
              <option value="na">{t('eligibility.atktNa')}</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="elig-income">{t('eligibility.income')}</label>
            <select
              id="elig-income"
              name="income"
              value={income}
              onChange={(e) => setIncome(e.target.value)}
              required
            >
              <option value="">{t('eligibility.incomePlaceholder')}</option>
              <option value="yes">{t('eligibility.incomeYes')}</option>
              <option value="no">{t('eligibility.incomeNo')}</option>
            </select>
          </div>

          <div className="btn-row">
            <button type="submit" className="btn">
              {t('eligibility.checkBtn')}
            </button>
            <button type="button" className="btn secondary" onClick={handleReset}>
              {t('eligibility.resetBtn')}
            </button>
          </div>
        </form>

        {result && (
          <div className={`result ${result.warn ? 'warn' : ''}`} role="status" aria-live="polite">
            {result.message}
          </div>
        )}
      </div>
    </section>
  );
}
