type JsonLdProps = {
  /** One schema.org object or a list of them. */
  data: object | object[];
};

/**
 * Structured data for search engines and AI agents (schema.org JSON-LD).
 * `<` is escaped so content can never close the script tag early.
 */
export function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
