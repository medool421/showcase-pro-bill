// The design system's QuoteForm, as a React island (client:visible). Same markup, classes, copy and validation.
// Posts JSON to `endpoint`. With no endpoint it simulates the send in demo mode, and fails openly otherwise.
// method="post" so that a submit before hydration never puts personal data in the address bar.
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  CLIENT_TYPES, EMPTY_QUOTE as EMPTY, PROJECTS, QUOTE_LABELS as LABELS, QUOTE_MAX, isClientType, isProject, validateQuote,
  type QuoteErrors as Errors, type QuoteKey as Key, type QuoteProject as Project, type QuoteValues as Values,
} from '../lib/quote';
import { telHref as tel } from '../lib/phone';

const PATHS: Record<string, string[]> = {
  check: ['M5 12.5l4.5 4.5L19 7'],
  alert: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 'M12 7.5v5', 'M12 16.5h.01'],
  chevron: ['M6 9l6 6 6-6'],
};
function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg className={`ub-icon ub-icon--${name}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
/** A number for this filled-in form: sent again after a cut connection, it still counts once. */
const newId = () => globalThis.crypto?.randomUUID?.() ?? '';

interface Props {
  title?: string;
  intro?: string;
  /** 1 when the form is the page's main content (/devis). */
  headingLevel?: 1 | 2;
  /** The model the request is about, sent with the request and shown above the fields. */
  model?: string;
  /** Projects ticked from the start. The form also reads ?projet= from its address. */
  projects?: Project[];
  /** Establishment type chosen from the start (hotel, salle, cafe, club, autre). The form also reads ?type=. */
  clientType?: string;
  endpoint?: string;
  demo?: boolean;
  phone?: string;
}

export default function QuoteForm({ title = 'Demander un devis', intro = 'Quatre champs suffisent. Un conseiller vous rappelle pour préciser le reste.', headingLevel = 2, model, projects = [], clientType = '', endpoint = '', demo = false, phone = '' }: Props) {
  const initial = (): Values => ({ ...EMPTY, type: clientType, projets: projects });
  const [v, setV] = useState<Values>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed' | 'busy'>('idle');
  const [tried, setTried] = useState(false);
  const uid = 'ubq-' + useId().replace(/[^A-Za-z0-9_-]/g, '');
  const formId = useRef('');
  const summaryRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef<HTMLDivElement>(null);
  const H = (headingLevel === 1 ? 'h1' : 'h2') as 'h1' | 'h2';

  // /devis?projet=snooker&type=salle ticks that table type and picks that client type. Only known values are read; nothing else from the URL.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const asked = params.getAll('projet').filter(isProject);
    const type = params.get('type');
    const knownType = isClientType(type) ? type : '';
    if (asked.length || knownType) setV((cur) => ({ ...cur, type: knownType || cur.type, projets: Array.from(new Set([...cur.projets, ...asked])) }));
  }, []);
  useEffect(() => { if (status === 'sent') sentRef.current?.focus(); }, [status]);

  function set<K extends keyof Values>(k: K, val: Values[K]) {
    const n = { ...v, [k]: val };
    // Changed since the last attempt: a new request.
    formId.current = '';
    setV(n);
    if (tried) setErrors(validateQuote(n));
  }
  function toggle(k: Project) {
    set('projets', v.projets.includes(k) ? v.projets.filter((x) => x !== k) : [...v.projets, k]);
  }
  const focusSummary = () => setTimeout(() => summaryRef.current?.focus(), 0);

  async function send(values: Values): Promise<'sent' | 'busy'> {
    if (endpoint) {
      formId.current ||= newId();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...values, modele: model ?? '', page: location.pathname, id: formId.current }),
      });
      if (res.status === 429) return 'busy';
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return 'sent';
    }
    if (demo) { await new Promise((r) => setTimeout(r, 1200)); return 'sent'; }
    throw new Error('No quote endpoint configured');
  }

  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (status === 'sending') return;
    setTried(true);
    const er = validateQuote(v);
    setErrors(er);
    if (Object.keys(er).length) { focusSummary(); return; }
    setStatus('sending');
    send(v).then((result) => { setStatus(result); if (result === 'busy') focusSummary(); }, () => { setStatus('failed'); focusSummary(); });
  }
  function reset() { formId.current = ''; setV(initial()); setErrors({}); setTried(false); setStatus('idle'); }

  if (status === 'sent') {
    return (
      <div className="ub-form ub-form--sent" role="status" tabIndex={-1} ref={sentRef}>
        <span className="ub-form__sent-icon"><Icon name="check" size={28} /></span>
        <H className="ub-form__title">Demande envoyée</H>
        <p>Merci, nous avons bien reçu votre demande. Nous vous appelons pour préciser votre besoin (modèles, quantités, livraison), puis nous établissons votre devis.</p>
        {demo && !endpoint && <p className="quote-demo">Version de travail : la demande n’a été transmise à personne.</p>}
        <button type="button" className="ub-btn ub-btn--ghost ub-btn--md" onClick={reset}><span className="ub-btn__label">Envoyer une autre demande</span></button>
      </div>
    );
  }

  function field(k: Key, control: (a: Record<string, string | undefined>) => ReactNode, opts: { hint?: string; optional?: boolean; wide?: boolean } = {}) {
    const id = `${uid}-${k}`, err = errors[k];
    const hintId = id + '-hint', errId = id + '-err';
    const describedBy = [opts.hint ? hintId : null, err ? errId : null].filter(Boolean).join(' ') || undefined;
    return (
      <div className={['ub-field', opts.wide && 'ub-field--wide', err && 'is-invalid'].filter(Boolean).join(' ')}>
        <label htmlFor={id} className="ub-field__label">{LABELS[k]}{opts.optional && <span className="ub-field__opt"> (facultatif)</span>}</label>
        {control({ id, 'aria-invalid': err ? 'true' : undefined, 'aria-describedby': describedBy, 'aria-required': opts.optional ? undefined : 'true' })}
        {opts.hint && <p id={hintId} className="ub-field__hint">{opts.hint}</p>}
        {err && <p id={errId} className="ub-field__error"><Icon name="alert" size={18} />{err}</p>}
      </div>
    );
  }
  const input = (k: Exclude<Key, 'type' | 'message'>, extra: Record<string, string> = {}) => (a: Record<string, string | undefined>) => (
    <input className="ub-input" name={k} value={v[k]} maxLength={QUOTE_MAX[k]} onChange={(e) => set(k, e.target.value)} {...extra} {...a} />
  );

  const errKeys = Object.keys(errors) as Key[];
  let summary: ReactNode = null;
  if (status === 'failed' || status === 'busy') {
    summary = (
      <div className="ub-form__summary" role="alert" tabIndex={-1} ref={summaryRef}>
        <Icon name="alert" />
        <div>
          <p className="ub-form__summary-title">{status === 'busy' ? 'Trop de demandes envoyées en peu de temps.' : 'L’envoi n’a pas abouti.'}</p>
          <p>{phone ? <>Réessayez dans {status === 'busy' ? 'une minute' : 'un instant'}, ou appelez-nous au <a className="ub-link" href={tel(phone)}>{phone}</a>.</> : `Réessayez dans ${status === 'busy' ? 'une minute' : 'un instant'}.`}</p>
        </div>
      </div>
    );
  } else if (tried && errKeys.length) {
    summary = (
      <div className="ub-form__summary" role="alert" tabIndex={-1} ref={summaryRef}>
        <Icon name="alert" />
        <div>
          <p className="ub-form__summary-title">{errKeys.length === 1 ? '1 champ à corriger' : `${errKeys.length} champs à corriger`}</p>
          <ul>
            {errKeys.map((k) => (
              <li key={k}><a href={`#${uid}-${k}`} onClick={(e) => { e.preventDefault(); document.getElementById(`${uid}-${k}`)?.focus(); }}>{LABELS[k]}</a></li>
            ))}
          </ul>
        </div>
      </div>
    );
  }
  const sending = status === 'sending';

  return (
    <form className="ub-form" method="post" noValidate onSubmit={submit} aria-labelledby={`${uid}-title`}>
      <H id={`${uid}-title`} className="ub-form__title">{title}</H>
      <p className="ub-form__intro">{intro}</p>
      {model && <p className="quote-model">Modèle : <span>{model}</span></p>}
      {summary}
      <div className="ub-form__grid">
        {field('societe', input('societe', { autoComplete: 'organization' }))}
        {field('type', (a) => (
          <div className="ub-select">
            <select className="ub-input" name="type" value={v.type} onChange={(e) => set('type', e.target.value)} {...a}>
              <option value="">Choisir</option>
              {CLIENT_TYPES.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
            </select>
            <Icon name="chevron" size={20} />
          </div>
        ))}
        {field('nom', input('nom', { autoComplete: 'name' }))}
        {field('telephone', input('telephone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' }), { hint: 'Fixe ou mobile. C’est le numéro auquel nous vous rappelons.' })}
        {field('email', input('email', { type: 'email', autoComplete: 'email' }), { optional: true })}
        {field('ville', input('ville', { autoComplete: 'address-level2' }), { optional: true })}
        <fieldset className="ub-field ub-field--wide">
          <legend className="ub-field__label">Type de table<span className="ub-field__opt"> (facultatif)</span></legend>
          <div className="ub-chips__list">
            {PROJECTS.map(([val, label]) => {
              const on = v.projets.includes(val);
              return (
                <label key={val} className="ub-chip">
                  <input type="checkbox" className="ub-sr" name="projets" value={val} checked={on} onChange={() => toggle(val)} />
                  <span className="ub-chip__face">{on && <Icon name="check" size={18} />}{label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {field('message', (a) => (
          <textarea className="ub-input" name="message" rows={4} maxLength={QUOTE_MAX.message} value={v.message} placeholder="Nombre de tables, surface de la salle, délai souhaité" onChange={(e) => set('message', e.target.value)} {...a} />
        ), { optional: true, wide: true })}
        {/* Left empty by people; filled by spam robots. The endpoint drops any request where it is set. */}
        <div className="ub-sr" aria-hidden="true">
          <label htmlFor={`${uid}-website`}>Ne pas remplir</label>
          <input id={`${uid}-website`} name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={(e) => set('website', e.target.value)} />
        </div>
      </div>
      <p className="quote-privacy">Vos coordonnées servent uniquement à traiter votre demande de devis.</p>
      <div className="ub-form__actions">
        <button type="submit" className={['ub-btn ub-btn--primary ub-btn--lg', sending && 'is-busy'].filter(Boolean).join(' ')}
          aria-busy={sending || undefined} aria-disabled={sending || undefined}>
          <span className="ub-btn__label">{sending ? 'Envoi en cours' : 'Envoyer la demande de devis'}</span>
          {sending && <span className="ub-btn__busy" aria-hidden="true"><i /><i /><i /></span>}
        </button>
        {phone && <p className="ub-form__aside">Ou par téléphone : <a className="ub-link" href={tel(phone)}>{phone}</a></p>}
      </div>
    </form>
  );
}
