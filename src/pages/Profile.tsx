import { MyAttendance } from "@/components/profile/MyAttendance";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Camera, Save } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { resolveAvatarUrl } from "@/lib/utils";
import { formatErrorMessage } from "@/lib/error-handler";
import { useQuery } from "@tanstack/react-query";

export default function Profile() {
  const { profile, roles, user } = useAuth();
  const { toast } = useToast();
  const primaryRole = roles[0]?.role || "member";
  const [isSaving, setIsSaving] = useState(false);

  const [profileData, setProfileData] = useState({
    full_name: "",
    email: "",
    phone: "",
    committee: "",
    graduation_year: "",
    linkedin_url: "",
    bio: "",
    crossing_year: "",
    line_name: "",
    chapter: "",
    current_company: "",
    current_position: "",
    industry: "",
    location: "",
  });

  const { data: fullProfile } = useQuery({
    queryKey: ["own-profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (profile) {
      setProfileData({
        full_name: profile.full_name || "",
        email: profile.email || "",
        phone: profile.phone || "",
        committee: profile.committee || "",
        graduation_year: profile.graduation_year?.toString() || "",
        linkedin_url: fullProfile?.linkedin_url || "",
        bio: fullProfile?.bio || "",
        crossing_year: fullProfile?.crossing_year?.toString() || "",
        line_name: fullProfile?.line_name || "",
        chapter: fullProfile?.chapter || "",
        current_company: fullProfile?.current_company || "",
        current_position: fullProfile?.current_position || "",
        industry: fullProfile?.industry || "",
        location: fullProfile?.location || "",
      });
    }
  }, [profile, fullProfile]);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: profileData.full_name,
          phone: profileData.phone,
          committee: profileData.committee,
          graduation_year: profileData.graduation_year ? parseInt(profileData.graduation_year) : null,
          linkedin_url: profileData.linkedin_url,
          bio: profileData.bio,
          crossing_year: profileData.crossing_year ? parseInt(profileData.crossing_year) : null,
          line_name: profileData.line_name,
          chapter: profileData.chapter,
          current_company: profileData.current_company || null,
          current_position: profileData.current_position || null,
          industry: profileData.industry || null,
          location: profileData.location || null,
        })
        .eq("user_id", user.id);

      if (error) throw error;

      toast({
        title: "Profile Updated",
        description: "Your profile has been saved successfully.",
      });
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: formatErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-2xl mx-auto">
        {/* Header */}
        <div>
          <h1 className="page-title">
            Profile
          </h1>
        </div>

        <MyAttendance />

        {/* Profile Card */}
        <Card className="glass-card overflow-hidden">
          {/* Cover Section */}
          <div className="h-24 bg-muted/60 sm:h-28" />
          
          <CardContent className="relative pt-0">
            {/* Avatar Section */}
            <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 -mt-12 sm:-mt-16 mb-6">
              <div className="relative">
                <Avatar className="w-24 h-24 sm:w-32 sm:h-32 border-4 border-background ">
                  <AvatarImage src={resolveAvatarUrl(profile?.avatar_url) || undefined} />
                  <AvatarFallback className="bg-primary text-primary-foreground text-2xl sm:text-3xl">
                    {profileData.full_name ? getInitials(profileData.full_name) : "?"}
                  </AvatarFallback>
                </Avatar>
                <Button
                  size="icon"
                  className="absolute -bottom-1 -right-1 rounded-full w-8 h-8 shadow-lg"
                >
                  <Camera className="w-4 h-4" />
                </Button>
              </div>
              <div className="text-center sm:text-left pb-2">
                <h2 className="text-xl font-semibold">
                  {profileData.full_name || "Member"}
                </h2>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-2">
                  <Badge className="border-border bg-transparent text-foreground">
                    {primaryRole.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                  </Badge>
                  {profileData.chapter && (
                    <Badge variant="outline" className="border-border text-muted-foreground">
                      {profileData.chapter}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <Separator className="mb-6" />

            {/* Bio Section */}
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="bio">About Me
                </Label>
                <Textarea
                  id="bio"
                  value={profileData.bio}
                  onChange={(e) =>
                    setProfileData((p) => ({ ...p, bio: e.target.value }))
                  }
                  placeholder="Share your story, interests, and what being a member means to you..."
                  className="min-h-[120px] resize-none bg-secondary/30"
                />
              </div>

              <Separator />

              {/* Basic Info */}
              <div>
                <h3 className="section-title mb-4">
                  Basic Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="full_name">Full Name
                    </Label>
                    <Input
                      id="full_name"
                      value={profileData.full_name}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, full_name: e.target.value }))
                      }
                      placeholder="Your full name"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      value={profileData.email}
                      disabled
                      
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number
                    </Label>
                    <Input
                      id="phone"
                      value={profileData.phone}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, phone: e.target.value }))
                      }
                      placeholder="(555) 123-4567"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="linkedin_url">LinkedIn Profile
                    </Label>
                    <Input
                      id="linkedin_url"
                      value={profileData.linkedin_url}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, linkedin_url: e.target.value }))
                      }
                      placeholder="https://linkedin.com/in/yourprofile"
                      className="bg-secondary/30"
                    />
                  </div>
                </div>
              </div>

              <Separator />

              {/* Fraternity Info */}
              <div>
                <h3 className="section-title mb-4">
                  Fraternity Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="chapter">Chapter
                    </Label>
                    <Input
                      id="chapter"
                      value={profileData.chapter}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, chapter: e.target.value }))
                      }
                      placeholder="e.g., Xi"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="line_name">Line Name
                    </Label>
                    <Input
                      id="line_name"
                      value={profileData.line_name}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, line_name: e.target.value }))
                      }
                      placeholder="Your line name"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="crossing_year">Crossing Year
                    </Label>
                    <Input
                      id="crossing_year"
                      value={profileData.crossing_year}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, crossing_year: e.target.value }))
                      }
                      placeholder="2024"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="committee">Committee</Label>
                    <Select
                      value={profileData.committee}
                      onValueChange={(value) =>
                        setProfileData((p) => ({ ...p, committee: value }))
                      }
                    >
                      <SelectTrigger className="bg-secondary/30">
                        <SelectValue placeholder="Select a committee" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="executive">Executive Board</SelectItem>
                        <SelectItem value="social">Social Committee</SelectItem>
                        <SelectItem value="philanthropy">Philanthropy</SelectItem>
                        <SelectItem value="recruitment">Recruitment</SelectItem>
                        <SelectItem value="finance">Finance</SelectItem>
                        <SelectItem value="academic">Academic Excellence</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Academic Info */}
              <div>
                <h3 className="section-title mb-4">
                  Academic Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="graduation_year">Graduation Year</Label>
                    <Input
                      id="graduation_year"
                      value={profileData.graduation_year}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, graduation_year: e.target.value }))
                      }
                      placeholder="2025"
                      className="bg-secondary/30"
                    />
                  </div>
                </div>
              </div>

              <Separator />

              {/* Career Info */}
              <div>
                <h3 className="section-title mb-4">
                  Career Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="current_position">Current Position</Label>
                    <Input
                      id="current_position"
                      value={profileData.current_position}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, current_position: e.target.value }))
                      }
                      placeholder="e.g., Analyst"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="current_company">Current Company</Label>
                    <Input
                      id="current_company"
                      value={profileData.current_company}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, current_company: e.target.value }))
                      }
                      placeholder="e.g., Goldman Sachs"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="industry">Industry</Label>
                    <Input
                      id="industry"
                      value={profileData.industry}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, industry: e.target.value }))
                      }
                      placeholder="e.g., Finance, Technology"
                      className="bg-secondary/30"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="location">Location
                    </Label>
                    <Input
                      id="location"
                      value={profileData.location}
                      onChange={(e) =>
                        setProfileData((p) => ({ ...p, location: e.target.value }))
                      }
                      placeholder="City, State"
                      className="bg-secondary/30"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <Button onClick={handleSaveProfile} disabled={isSaving} className="min-w-[140px]">
                  <Save className="w-4 h-4 mr-2" />
                  {isSaving ? "Saving..." : "Save Profile"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}