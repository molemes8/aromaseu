import type { ReactNode } from "react";
import { PageHeading } from "@/components/ui/PageHeading";
import type { InstitutionalContent } from "@/lib/institutional";

interface InstitutionalPageProps {
  content: InstitutionalContent;
  eyebrow?: string;
  footerSlot?: ReactNode;
}

export function InstitutionalPage({
  content,
  eyebrow = "Aroma Seu",
  footerSlot,
}: InstitutionalPageProps) {
  return (
    <article className="mx-auto max-w-3xl px-5 py-10 md:px-8 md:py-16">
      <PageHeading eyebrow={eyebrow} title={content.title}>
        <p>{content.intro}</p>
      </PageHeading>

      <div className="space-y-10">
        {content.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-serif text-2xl text-cafe">{section.heading}</h2>
            <div className="mt-3 space-y-3 text-base leading-relaxed text-cafe-suave">
              {section.body.map((paragraph, idx) => (
                <p key={`${section.heading}-p-${idx}`}>{paragraph}</p>
              ))}
              {section.items && section.items.length > 0 && (
                <ul className="list-disc space-y-2 pl-5 pt-1 text-sm leading-relaxed text-cafe-suave sm:text-base">
                  {section.items.map((item, idx) => (
                    <li key={`${section.heading}-li-${idx}`}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ))}
      </div>

      {footerSlot && <div className="mt-12 border-t border-areia pt-8">{footerSlot}</div>}
    </article>
  );
}
