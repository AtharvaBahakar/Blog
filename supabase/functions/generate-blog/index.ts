import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { keywords, tone = "professional", length = "medium" } = await req.json();

    if (!keywords || keywords.length === 0) {
      return new Response(
        JSON.stringify({ error: "Keywords are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const wordCount = length === "short" ? "500-800" : length === "medium" ? "1000-1500" : "2000-2500";
    
    const systemPrompt = `You are an expert SEO content writer. Generate high-quality, SEO-optimized blog posts that:
- Are engaging and informative
- Naturally incorporate the given keywords throughout the content
- Include proper headings (H2, H3) structure
- Have a compelling introduction and conclusion
- Include a meta description
- Are optimized for search engines while being reader-friendly

Format your response as JSON with the following structure:
{
  "title": "The blog post title (60 chars max, include main keyword)",
  "metaDescription": "Meta description for SEO (150-160 chars)",
  "content": "The full blog post content in markdown format with proper headings",
  "seoScore": number between 70-100 based on optimization quality
}`;

    const userPrompt = `Write a ${tone} blog post about: ${keywords.join(", ")}. 
Target word count: ${wordCount} words.
Tone: ${tone}
Main keywords to target: ${keywords.join(", ")}

Generate a comprehensive, SEO-optimized blog post that ranks well in search engines.`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add more credits." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      throw new Error(`AI gateway error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("No content generated");
    }

    let parsedContent;
    try {
      parsedContent = JSON.parse(content);
    } catch {
      // If JSON parsing fails, wrap the content
      parsedContent = {
        title: "Generated Blog Post",
        metaDescription: "",
        content: content,
        seoScore: 75,
      };
    }

    return new Response(
      JSON.stringify(parsedContent),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error generating blog:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to generate blog" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
