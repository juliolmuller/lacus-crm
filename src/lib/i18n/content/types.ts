/**
 * Facts the public pages quote, the same in every language.
 */
export interface PublicPageFacts {
  email: string;
  responsible: string;
  /**
   * Date of the last update, already formatted.
   */
  updatedAt: string;
}

/**
 * A long public page in one language. These texts stay out of `../messages`, so
 * they never reach the browser bundle.
 */
export interface PublicPage {
  body: (facts: PublicPageFacts) => React.JSX.Element;
  description: string;
  title: string;
}
