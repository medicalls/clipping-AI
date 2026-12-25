import View from "@/views/refunds";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/refunds", (await params).lang);
export default View;
