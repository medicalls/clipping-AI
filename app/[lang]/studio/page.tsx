import View from "@/views/studio";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/studio", (await params).lang);
export default View;
