export interface AcademicEntry {
  title: string
  href?: string
  location?: string
  session?: string
  source?: string
  detail?: string
  authors?: string[]
  relatedLinks?: { label: string; links: { title: string; href: string }[] }
}

interface AcademicSection {
  id: string
  title: string
  entries: AcademicEntry[]
}

export const researchInterests = "High-dimensional probability, stochastic analysis, random matrices, optimization, algebraic combinatorics, machine learning, algorithm analysis, online learning, permutation patterns, random graphs, and computational group theory."

export const academicSections: AcademicSection[] = [
  {
    id: "education",
    title: "Education",
    entries: [
      {
        title: "Passed the Algebra Ph.D. Qualifying Exam",
        detail: "Aug 2026",
        relatedLinks: {
          label: "Exam",
          links: [{ title: "PDF", href: "https://artsci.tamu.edu/mathematics/_files/_docs/phd/quals/nalgebra/a26.pdf" }]
        }
      },
      {
        title: "B.S. in Mathematics with Honors — Texas A&M University",
        detail: "May 2026"
      },
      {
        title: "Summa cum laude — Grand Oaks High School",
        detail: "May 2024"
      }
    ]
  },
  {
    id: "papers",
    title: "Publications & Preprints",
    entries: [
      {
        title: "Enumerating Pyranim Isomorphisms",
        href: "https://arxiv.org/abs/2611.16153",
        authors: ["Yoav Binyamin", "Evan Kniffen"],
        source: "arXiv",
        detail: "November 12, 2026",
        relatedLinks: {
          label: "OEIS",
          links: [
            { title: "A400758", href: "https://oeis.org/A400758" },
            { title: "A403522", href: "https://oeis.org/A403522" }
          ]
        }
      },
      {
        title: "Individual Cattle as Agents and Their Behavior in Healthy and Disease States in an Integrated Beef Production System: An Agent-based Simulation Approach",
        href: "https://doi.org/10.1093/jas/skag272.243",
        source: "Journal of Animal Science",
        detail: "September 29, 2026"
      }
    ]
  },
  {
    id: "talks",
    title: "Presentations",
    entries: [
      {
        title: "Pyranim: A Combinatorial Game of Doom and Despair",
        href: "https://meetings.ams.org/math/jmm2027/meetingapp.cgi/Paper/65775",
        authors: ["Evan Kniffen", "Yoav Binyamin"],
        location: "JMM, Chicago",
        session: "AMS Contributed Paper Session on Combinatorics, I",
        detail: "January 12, 2027"
      },
      {
        title: "Optimizing Pyranim Play",
        href: "https://meetings.ams.org/math/jmm2027/meetingapp.cgi/Paper/72870",
        authors: ["Yoav Binyamin", "Evan Kniffen"],
        location: "JMM, Chicago",
        session: "AMS-PME Undergraduate Student Poster Session, II",
        detail: "January 14, 2027"
      },
      {
        title: "The Asymptotic Winner of Niedermaier’s Dart Game",
        href: "https://meetings.ams.org/math/jmm2027/meetingapp.cgi/Paper/66837",
        authors: ["Evan Kniffen"],
        location: "JMM, Chicago",
        session: "PME Contributed Session on Research by Undergraduates, I",
        detail: "January 13, 2027"
      },
      {
        title: "Pyranim: A Combinatorial Game of Doom and Despair",
        href: "https://meetings.ams.org/math/fall2026w/meetingapp.cgi/Paper/67514",
        authors: ["Evan Kniffen", "Yoav Binyamin"],
        location: "AMS Western Sectional",
        session: "AMS Contributed Paper Session, III",
        detail: "November 8, 2026"
      },
      {
        title: "Pyranim: A Combinatorial Game of Doom and Despair",
        href: "https://sites.google.com/view/26-tx-la-umc/schedule-and-abstracts",
        authors: ["Yoav Binyamin", "Evan Kniffen"],
        location: "Texas–Louisiana UMC, Baton Rouge",
        detail: "April 11, 2026"
      },
      {
        title: "Stochastic Modeling of Bovine Respiratory Disease Using Agent-Based Modeling",
        href: "https://meetings.ams.org/math/jmm2026/meetingapp.cgi/Paper/57977",
        authors: ["Evan Kniffen", "Adeolu Adekunle", "Pradyumn Agnoor", "Oghenemarho Akpenyi", "Sayok Bose"],
        location: "JMM, Washington, DC",
        session: "AMS-PME Undergraduate Student Poster Session, I",
        detail: "January 6, 2026"
      },
      {
        title: "Stochastic Modeling of Bovine Respiratory Disease Using Agent-Based Modeling",
        href: "https://franksottile.github.io/HUR/URS_25.html",
        authors: ["Evan Kniffen"],
        location: "Texas A&M URS, College Station",
        detail: "October 6, 2025"
      }
    ]
  },
  {
    id: "teaching",
    title: "Teaching",
    entries: [
      {
        title: "MATH 221 — Several Variable Calculus w/ Dr. Michael Willis",
        location: "TAMU",
        detail: "Spring 2027"
      },
      {
        title: "MATH 151/152 — Engineering Mathematics I & II w/ Dr. Jacob Mashburn",
        location: "TAMU",
        detail: "Fall 2026"
      },
      {
        title: "MYMathApps: Calculus w/ Dr. Philip Yasskin (textbook writing)",
        location: "TAMU",
        detail: "Summer 2026"
      },
      {
        title: "RCEL 003 — Deep Learning w/ Dr. Millard McElwee",
        location: "Rice",
        detail: "Summer 2026"
      },
      {
        title: "RCEL 008 — C++ for Human Spaceflight w/ Dr. Gagan Srivastava",
        location: "Rice",
        detail: "Summer 2026"
      }
    ]
  },
  {
    id: "awards",
    title: "Awards & honors",
    entries: [
      { title: "The Oliver Prize, Texas A&M Department of Mathematics", detail: "Sep 2026" },
      { title: "First Place, Texas A&M Student Research Week", detail: "Mar 2026" },
      { title: "Texas A&M Arts & Sciences Dean’s Honor Roll", detail: "Mar 2026" },
      { title: "First Place, Jane Street Estimathon at JMM", detail: "Jan 2026" },
      { title: "Texas A&M Engineering Distinguished Student", detail: "Aug 2025, Dec 2024" },
      { title: "Second Place, Texas A&M Integration Bee", detail: "Mar 2025" },
      { title: "Fifth Place, Cambridge–Oxford Integration Bee", detail: "Dec 2024" },
      { title: "Top 10%, Junior Breakthrough Challenge", detail: "Jul 2024" },
      { title: "University Interscholastic League Mathematics State Champion", detail: "Jun 2024" },
      { title: "Texas Math and Science Coaches Association Mathematics State Champion", detail: "May 2024" },
      { title: "The Woodlands Rotary Club Student of the Year", detail: "Apr 2024" },
      { title: "Presidential Volunteer Service Award", detail: "Aug 2023" },
      { title: "AP Scholar with Distinction Award", detail: "Jul 2023" },
      { title: "NASA HUNCH Finalist Honorable Mention", detail: "Feb 2023" }
    ]
  },
  {
    id: "funding",
    title: "Funding",
    entries: [
      { title: "Beverly N. & William B. Jones Fund Scholarship", detail: "Aug 2026, Sep 2025" },
      { title: "Avilés–Johnson Fellowship in Mathematics", detail: "Feb 2026" },
      { title: "Charles R. & Jane C. Haile Endowment Scholarship", detail: "Oct 2024" },
      { title: "Shamrock Roofing: Shamrock Cares Scholarship", detail: "Sep 2024" },
      { title: "Texas A&M Engineering Grant", detail: "Sep 2024" },
      { title: "Recycled Materials Association GCR Engineering Scholarship", detail: "Jun 2024" }
    ]
  },
  {
    id: "outreach",
    title: "Outreach",
    entries: [
      {
        title: "Tournament Organizer — Berkeley Math Tournament",
        detail: "Oct 2024–present"
      },
      {
        title: "Volunteer — Texas A&M Math Club",
        detail: "Nov 2024–present"
      },
      {
        title: "Problem Writer — Integration Bee Austria",
        detail: "Oct 2024–Jun 2026"
      },
      {
        title: "Founder — Kniff’s Knapsacks",
        href: "https://www.kniffsknapsacks.org/",
        detail: "Jun 2023–Jul 2025",
        relatedLinks: {
          label: "Press",
          links: [{ title: "Woodlands Online", href: "https://www.woodlandsonline.com/npps/story.cfm?nppage=76965" }]
        }
      }
    ]
  },
  {
    id: "professional",
    title: "Professional experience",
    entries: [
      { title: "Pricing Analyst Intern", source: "Novvia Group", detail: "May–Aug 2025" },
      { title: "Data Analytics Intern", source: "Approtec Ran-Le", detail: "May 2024–Jul 2025" },
      { title: "Software Engineering Intern", source: "NexusTrade", detail: "Jun 2023–Jul 2024" },
      { title: "Team Member", source: "Chick-fil-A", detail: "Jun 2021–Aug 2024" }
    ]
  },
  {
    id: "certificates",
    title: "Certificates",
    entries: [
      { title: "Hands-on Start to Wolfram Mathematica Certification", source: "Wolfram U", detail: "Oct 2024" },
      { title: "Certificate in Physics: Forces & Motion", source: "Schoolhouse.world", detail: "Dec 2023" },
      { title: "Certificate in SAT Tutoring", source: "Schoolhouse.world", detail: "Nov 2023" },
      { title: "Rice ELITE Deep Learning Certificate", source: "Rice University", detail: "Jun 2023" },
      { title: "Certified SolidWorks Associate", source: "Dassault Systèmes", detail: "May 2022" }
    ]
  },
  {
    id: "affiliations",
    title: "Affiliations",
    entries: [
      { title: "American Mathematical Association", source: "Texas A&M University", detail: "Aug 2026" },
      { title: "Undrafted Free Agent (C)", source: "National Basketball Association", detail: "Jun 2026" },
      { title: "Ordained Minister", source: "American Marriage Ministries", detail: "May 2026" },
      { title: "Pi Mu Epsilon", source: "Texas A&M University", detail: "Aug 2024" },
      { title: "Junior Achievement of Southeast Texas", source: "Junior Achievement", detail: "Mar 2022" }
    ]
  }
]
