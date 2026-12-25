import View from "@/views/ad";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/studio/ad", (await params).lang);
export default View;
