import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FileText,
  Plus,
  Sparkles,
  LogOut,
  BarChart3,
  Clock,
  TrendingUp,
  Loader2,
  X,
  Copy,
  Download,
  Trash2,
  Eye,
} from "lucide-react";
import { User, Session } from "@supabase/supabase-js";
import { format } from "date-fns";

interface Blog {
  id: string;
  title: string;
  content: string;
  keywords: string[];
  word_count: number;
  seo_score: number;
  status: string;
  created_at: string;
}

interface Profile {
  subscription_plan: string;
  credits_remaining: number;
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [selectedBlog, setSelectedBlog] = useState<Blog | null>(null);
  
  // Generator form state
  const [keywords, setKeywords] = useState("");
  const [tone, setTone] = useState("professional");
  const [length, setLength] = useState("medium");

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (!session?.user) {
        navigate("/auth");
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      
      if (!session?.user) {
        navigate("/auth");
      } else {
        fetchData(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const fetchData = async (userId: string) => {
    setIsLoading(true);
    try {
      // Fetch profile
      const { data: profileData } = await supabase
        .from("profiles")
        .select("subscription_plan, credits_remaining")
        .eq("user_id", userId)
        .single();
      
      setProfile(profileData);

      // Fetch blogs
      const { data: blogsData } = await supabase
        .from("blogs")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      
      setBlogs(blogsData || []);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const handleGenerate = async () => {
    if (!keywords.trim()) {
      toast({
        title: "Keywords required",
        description: "Please enter at least one keyword.",
        variant: "destructive",
      });
      return;
    }

    if (profile && profile.credits_remaining <= 0) {
      toast({
        title: "No credits remaining",
        description: "Please upgrade your plan to generate more blogs.",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);

    try {
      const keywordArray = keywords.split(",").map((k) => k.trim()).filter(Boolean);

      const { data, error } = await supabase.functions.invoke("generate-blog", {
        body: { keywords: keywordArray, tone, length },
      });

      if (error) {
        throw error;
      }

      if (data.error) {
        throw new Error(data.error);
      }

      // Save the blog
      const wordCount = data.content?.split(/\s+/).length || 0;
      
      const { data: savedBlog, error: saveError } = await supabase
        .from("blogs")
        .insert({
          user_id: user?.id,
          title: data.title,
          content: data.content,
          keywords: keywordArray,
          word_count: wordCount,
          seo_score: data.seoScore || 75,
          status: "draft",
        })
        .select()
        .single();

      if (saveError) throw saveError;

      // Update credits
      if (profile) {
        await supabase
          .from("profiles")
          .update({ credits_remaining: profile.credits_remaining - 1 })
          .eq("user_id", user?.id);
        
        setProfile({ ...profile, credits_remaining: profile.credits_remaining - 1 });
      }

      setBlogs([savedBlog, ...blogs]);
      setShowGenerator(false);
      setKeywords("");
      setSelectedBlog(savedBlog);

      toast({
        title: "Blog generated!",
        description: "Your SEO-optimized blog post is ready.",
      });
    } catch (error: any) {
      toast({
        title: "Generation failed",
        description: error.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteBlog = async (blogId: string) => {
    try {
      await supabase.from("blogs").delete().eq("id", blogId);
      setBlogs(blogs.filter((b) => b.id !== blogId));
      if (selectedBlog?.id === blogId) setSelectedBlog(null);
      toast({ title: "Blog deleted" });
    } catch {
      toast({ title: "Failed to delete", variant: "destructive" });
    }
  };

  const copyToClipboard = (content: string) => {
    navigator.clipboard.writeText(content);
    toast({ title: "Copied to clipboard!" });
  };

  const downloadMarkdown = (blog: Blog) => {
    const blob = new Blob([`# ${blog.title}\n\n${blog.content}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${blog.title.replace(/\s+/g, "-").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const stats = [
    { label: "Total Blogs", value: blogs.length, icon: FileText },
    { label: "Avg SEO Score", value: blogs.length ? Math.round(blogs.reduce((a, b) => a + b.seo_score, 0) / blogs.length) : 0, icon: TrendingUp },
    { label: "Credits Left", value: profile?.credits_remaining || 0, icon: Sparkles },
    { label: "This Month", value: blogs.filter((b) => new Date(b.created_at).getMonth() === new Date().getMonth()).length, icon: Clock },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card sticky top-0 z-40">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-primary rounded-xl flex items-center justify-center shadow-glow">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-xl font-display font-bold text-foreground">BlogForge</span>
          </div>
          <div className="flex items-center gap-4">
            <Badge variant="secondary" className="font-medium">
              {profile?.subscription_plan?.toUpperCase() || "FREE"}
            </Badge>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-6 py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {stats.map((stat) => (
            <div key={stat.label} className="glass-card p-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <stat.icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-display font-bold text-foreground">{stat.value}</p>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Main Content */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Blog List */}
          <div className="lg:col-span-1">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-semibold text-foreground">Your Blogs</h2>
              <Button variant="glow" size="sm" onClick={() => setShowGenerator(true)}>
                <Plus className="w-4 h-4 mr-1" />
                New Blog
              </Button>
            </div>

            <div className="space-y-3">
              {blogs.length === 0 ? (
                <div className="glass-card p-8 text-center">
                  <Sparkles className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="font-medium text-foreground mb-2">No blogs yet</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Generate your first AI-powered blog post
                  </p>
                  <Button variant="glow" onClick={() => setShowGenerator(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create Blog
                  </Button>
                </div>
              ) : (
                blogs.map((blog) => (
                  <div
                    key={blog.id}
                    onClick={() => setSelectedBlog(blog)}
                    className={`glass-card p-4 cursor-pointer transition-all hover:shadow-glow ${
                      selectedBlog?.id === blog.id ? "ring-2 ring-primary" : ""
                    }`}
                  >
                    <h3 className="font-medium text-foreground line-clamp-1 mb-2">{blog.title}</h3>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="secondary" className="text-xs">
                        SEO: {blog.seo_score}%
                      </Badge>
                      <span className="text-xs text-muted-foreground">{blog.word_count} words</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      {format(new Date(blog.created_at), "MMM d, yyyy")}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Content Preview / Generator */}
          <div className="lg:col-span-2">
            {showGenerator ? (
              <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-display font-semibold text-foreground">Generate New Blog</h2>
                  <Button variant="ghost" size="icon" onClick={() => setShowGenerator(false)}>
                    <X className="w-5 h-5" />
                  </Button>
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="keywords">Keywords (comma-separated)</Label>
                    <Input
                      id="keywords"
                      placeholder="e.g., AI marketing, content strategy, SEO tips"
                      value={keywords}
                      onChange={(e) => setKeywords(e.target.value)}
                      className="h-12"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Tone</Label>
                      <Select value={tone} onValueChange={setTone}>
                        <SelectTrigger className="h-12">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="professional">Professional</SelectItem>
                          <SelectItem value="casual">Casual</SelectItem>
                          <SelectItem value="educational">Educational</SelectItem>
                          <SelectItem value="persuasive">Persuasive</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Length</Label>
                      <Select value={length} onValueChange={setLength}>
                        <SelectTrigger className="h-12">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="short">Short (~600 words)</SelectItem>
                          <SelectItem value="medium">Medium (~1200 words)</SelectItem>
                          <SelectItem value="long">Long (~2200 words)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <Button
                    variant="glow"
                    size="lg"
                    className="w-full"
                    onClick={handleGenerate}
                    disabled={isGenerating}
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin mr-2" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-5 h-5 mr-2" />
                        Generate Blog
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : selectedBlog ? (
              <div className="glass-card p-6">
                <div className="flex items-start justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-2xl font-display font-bold text-foreground mb-2">
                      {selectedBlog.title}
                    </h2>
                    <div className="flex items-center gap-3 flex-wrap">
                      <Badge variant="secondary">SEO: {selectedBlog.seo_score}%</Badge>
                      <span className="text-sm text-muted-foreground">{selectedBlog.word_count} words</span>
                      <span className="text-sm text-muted-foreground">
                        {format(new Date(selectedBlog.created_at), "MMMM d, yyyy")}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => copyToClipboard(selectedBlog.content)}
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => downloadMarkdown(selectedBlog)}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleDeleteBlog(selectedBlog.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="flex gap-2 flex-wrap mb-6">
                  {selectedBlog.keywords.map((kw) => (
                    <Badge key={kw} variant="outline">
                      {kw}
                    </Badge>
                  ))}
                </div>

                <div className="prose prose-sm max-w-none text-foreground">
                  <div className="whitespace-pre-wrap">{selectedBlog.content}</div>
                </div>
              </div>
            ) : (
              <div className="glass-card p-12 text-center">
                <Eye className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-xl font-display font-semibold text-foreground mb-2">
                  Select a blog to preview
                </h3>
                <p className="text-muted-foreground mb-6">
                  Click on any blog from the list or create a new one
                </p>
                <Button variant="glow" onClick={() => setShowGenerator(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Generate New Blog
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
