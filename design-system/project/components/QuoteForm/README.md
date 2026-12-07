# QuoteForm

The Demander un devis form: a serif title, four required fields, three optional ones and the project chips, set as underlined fields with no panel around them, with inline errors, an error summary and a sent state.

## Use

- On the /devis page and at the foot of product and Solutions pages, in a section on `surface-alt`. Pre-fill what the page already knows with `initialValues` (the client type on a Solutions page, `projets: ['tables']` on a table page).
- Required: Société ou établissement, Type d'établissement, Nom et prénom, Téléphone. Optional, and labelled “(facultatif)”: E-mail, Ville, Votre projet, Votre message.
- Errors appear after the first submit, under each field with the alert glyph, and in a summary at the top that takes focus and links to each field. They update as the person types.
- `onSubmit` receives the values once they validate. Post them to the serverless function that sends the email and stores the lead; resolve to show “Demande envoyée”, reject to show the failure message with the phone number.

## Props

- `onSubmit(values)`: returns a promise. Values: `societe`, `type` (`hotel`, `salle`, `cafe`, `club`, `autre`), `nom`, `telephone`, `email`, `ville`, `projets` (`tables`, `equipements`, `amenagement`), `message`.
- `initialValues`, `title` (default “Demander un devis”), `intro`, `successMessage`, `phone` (shown beside the button and in the failure message).
- `validateQuote(values)` is exported for the server to run the same checks.

## Copy to confirm with the owner

The intro (“Quatre champs suffisent. Un conseiller vous rappelle pour préciser le reste.”) and the sent message (“Merci. Un conseiller vous rappelle pour préciser votre projet.”) describe a call-back. Change them if the follow-up works differently.

## Don't

- Don't add required fields. Every extra field costs requests.
- Don't ask for budget or a price range; the quote is the company's job.
- Don't replace the labels with placeholders.
