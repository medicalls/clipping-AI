import View from "@/views/clipapodcast";
import { meta, type Params } from "@/lib/pages";
export const generateMetadata = async ({ params }: Params) => meta("/guides/clip-a-podcast", (await params).lang);
export default View;
