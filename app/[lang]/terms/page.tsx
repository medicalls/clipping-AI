import View from "@/views/terms";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/terms", (await params).lang);
export default View;
