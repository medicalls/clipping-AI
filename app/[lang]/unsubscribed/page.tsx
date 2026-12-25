import View from "@/views/unsubscribed";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/unsubscribed", (await params).lang);
export default View;
