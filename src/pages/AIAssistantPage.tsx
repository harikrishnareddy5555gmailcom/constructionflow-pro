import { PageHeader } from "@/components/PageHeader";
import { AIAssistant } from "@/components/AIAssistant";

export default function AIAssistantPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="AI Assistant" description="Talk or type — record expenses, transfers, borrowings, work logs, or ask questions about your finances." />
      <AIAssistant variant="inline" />
    </div>
  );
}
