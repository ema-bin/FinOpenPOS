import Link from "next/link";
import { ArrowRightIcon, BookOpenIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TUTORIALS } from "@/components/tutorials/registry";

export default function TutorialsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <BookOpenIcon className="h-6 w-6" />
          Tutoriales
        </h1>
        <p className="text-sm text-muted-foreground">
          Guías paso a paso para configurar la app y resolver las tareas de todos los días.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {TUTORIALS.map((tutorial) => (
          <Link key={tutorial.slug} href={`/admin/tutorials/${tutorial.slug}`} className="block">
            <Card className="h-full transition-colors hover:border-lime-500/50">
              <CardHeader>
                <CardTitle className="text-base">{tutorial.title}</CardTitle>
                <CardDescription>{tutorial.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <span className="inline-flex items-center gap-1 text-sm font-medium text-lime-700 dark:text-lime-300">
                  Ver tutorial
                  <ArrowRightIcon className="h-4 w-4" />
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
