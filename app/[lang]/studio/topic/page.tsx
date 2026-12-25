import View from "@/views/topic";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/studio/topic", (await params).lang);
export default View;
