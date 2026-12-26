import { browserLanguage, languages, savedLanguage, saveLanguage, type Language } from './language';
import { strings } from './strings';

/** Offers the languages, and following the browser. `onSaved` is to load the page again. */
export function renderLanguageChoice(container: HTMLElement, onSaved: () => void): void {
  const choice = document.createElement('select');
  choice.append(
    option('', strings.browserLanguage(languages[browserLanguage].name)),
    ...Object.entries(languages).map(([id, { name }]) => {
      const created = option(id, name);
      created.lang = id;
      return created;
    }),
  );
  choice.value = savedLanguage() ?? '';
  const label = document.createElement('label');
  label.append(strings.language, choice);

  const problem = document.createElement('p');
  problem.className = 'warning';
  problem.setAttribute('role', 'status');
  problem.hidden = true;
  problem.textContent = strings.languageNotSaved;

  choice.addEventListener('change', () => {
    try {
      saveLanguage(choice.value === '' ? null : (choice.value as Language));
    } catch (error) {
      console.warn(error);
      problem.hidden = false;
      return;
    }
    onSaved();
  });
  container.replaceChildren(label, problem);
}

function option(value: string, text: string): HTMLOptionElement {
  const created = document.createElement('option');
  created.value = value;
  created.textContent = text;
  return created;
}
