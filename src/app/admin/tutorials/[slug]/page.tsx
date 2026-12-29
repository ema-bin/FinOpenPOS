import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { tutorialBySlug } from "@/components/tutorials/registry";

type RouteParams = { params: { slug: string } };

export default function TutorialPage({ params }: RouteParams) {
  const tutorial = tutorialBySlug(params.slug);
  if (!tutorial) notFound();

  const Content = tutorial.Content;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link
          href="/admin/tutorials"
          className="inline-flex min-h-8 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Todos los tutoriales
        </Link>
        <h1 className="text-2xl font-semibold">{tutorial.title}</h1>
        <p className="text-sm text-muted-foreground">{tutorial.description}</p>
      </div>

      <Content />
    </div>
  );
}
