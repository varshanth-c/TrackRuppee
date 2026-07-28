import { useLanguage } from "@/contexts/LanguageContext";

// UI Components
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Icons
import { BrainCircuit, IndianRupee } from "lucide-react";

export default function Settings() {
  const { t } = useLanguage();

  // Dark mode now lives in the navbar (ThemeToggle) via the global
  // ThemeProvider, not here — it needs to be applied at the app root so
  // it stays correct on every page, not just while this page is mounted.

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold">{t("settings")}</h1>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-primary" />
            AI Assistant
          </CardTitle>
        </CardHeader>
        <CardContent>
            <div className="flex items-center justify-between text-sm">
                <p className="text-muted-foreground">NL-to-SQL Query Engine</p>
                <p className="font-medium">Gemini (primary), Groq (fallback)</p>
            </div>
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
             <IndianRupee className="w-5 h-5 text-primary" />
             Localization
          </CardTitle>
        </CardHeader>
        <CardContent>
             <div className="flex items-center justify-between text-sm">
                <p className="text-muted-foreground">Detected Local Currency</p>
                <p className="font-medium">Indian Rupee (INR)</p>
             </div>
        </CardContent>
      </Card>

    </div>
  );
}