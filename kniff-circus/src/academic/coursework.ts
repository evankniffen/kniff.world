export interface Course {
  code: string
  title: string
  honors?: boolean
  topics?: string
}

interface CourseGroup {
  term?: string
  courses: Course[]
}

export interface CourseSection {
  id: string
  title: string
  groups: CourseGroup[]
}

export const courseSections: CourseSection[] = [
  {
    id: "graduate",
    title: "Texas A&M University — Graduate",
    groups: [
      {
        term: "Spring 2027",
        courses: [
          { code: "ECEN 732", title: "Online Decision Making and Learning", topics: "machine learning ML, artificial intelligence AI, bandits, regret, sequential decisions, decision theory, online optimization" },
          { code: "MATH 606", title: "Theory of Probability I", topics: "random variables, distributions, expectation, independence, limit theorems, measure theory" },
          { code: "MATH 608", title: "Real Variables II", topics: "real analysis, measure theory, Lebesgue integration, convergence" },
        ],
      },
      {
        term: "Fall 2026",
        courses: [
          { code: "MATH 607", title: "Real Variables I", topics: "real analysis, measure theory, metric spaces, limits, convergence" },
          { code: "MATH 630", title: "Combinatorics", topics: "discrete mathematics, graph theory, enumeration, generating functions, proofs" },
          { code: "MATH 689", title: "Statistical Learning Theory", topics: "machine learning ML, artificial intelligence AI, data science, probability, prediction, classification, supervised learning, generalization, sample complexity" },
        ],
      },
    ],
  },
  {
    id: "undergraduate",
    title: "Texas A&M University — Undergraduate",
    groups: [
      {
        term: "Spring 2026",
        courses: [
          { code: "COMM 203", title: "Public Speaking", topics: "speeches, oral presentations, rhetoric, persuasion" },
          { code: "CSCE 111", title: "Computer Science Concepts and Programming", topics: "coding, software development, computer programming, programming languages, algorithms, problem solving, debugging" },
          { code: "GEOL 101", title: "Principles of Geology", topics: "rocks, minerals, plate tectonics, geologic processes" },
          { code: "GEOL 102", title: "Principles of Geology Laboratory", topics: "rocks, minerals, geology experiments, identification, maps" },
          { code: "MATH 416", title: "Modern Algebra II", honors: true, topics: "abstract algebra, group theory, rings, fields, polynomials, symmetry, homomorphisms" },
          { code: "MATH 423", title: "Linear Algebra II", honors: true, topics: "matrices, vector spaces, eigenvalues, eigenvectors, linear transformations, inner products" },
          { code: "MATH 447", title: "Integration and Measure Theory", honors: true, topics: "real analysis, Lebesgue measure, measurable functions, integrals, convergence" },
          { code: "MATH 482", title: "Research Seminar", honors: true, topics: "mathematical research, exposition, presentations" },
        ],
      },
      {
        term: "Fall 2025",
        courses: [
          { code: "MATH 409", title: "Analysis on the Real Line", topics: "real analysis, limits, continuity, derivatives, sequences, series, convergence, proofs" },
          { code: "MATH 411", title: "Mathematical Probability", honors: true, topics: "random variables, distributions, expected value, conditional probability, independence, Bayes" },
          { code: "MATH 415", title: "Modern Algebra I", honors: true, topics: "abstract algebra, group theory, rings, symmetry, permutations, homomorphisms" },
          { code: "MATH 431", title: "Structural Methods in Combinatorics", topics: "discrete mathematics, graph theory, enumeration, combinatorial structures, proofs" },
          { code: "MATH 490", title: "The Putnam Challenge", topics: "math competition, olympiad, problem solving, proofs" },
          { code: "MATH 634", title: "Stochastic Calculus", topics: "probability, stochastic processes, Brownian motion, martingales, Ito integrals, stochastic differential equations SDE" },
        ],
      },
      {
        term: "Spring 2025",
        courses: [
          { code: "CSCE 120", title: "Program Design and Concepts", topics: "coding, software engineering, software development, programming languages, C++, object oriented programming OOP, algorithms, debugging" },
          { code: "CSCE 222", title: "Discrete Structures for Computing", topics: "discrete mathematics, algorithms, logic, proofs, sets, relations, recursion, combinatorics, graph theory" },
          { code: "ENGR 216", title: "Experimental Physics and Engineering Laboratory II: Mechanics", topics: "classical physics, motion, force, energy, Newtonian mechanics, experiments" },
          { code: "ISEN 320", title: "Operations Research I", topics: "optimization, operations modelling, linear programming LP, decision science" },
          { code: "MATH 300", title: "Foundations of Mathematics", topics: "proofs, logic, sets, functions, relations, mathematical induction" },
          { code: "MATH 308", title: "Differential Equations", topics: "ordinary differential equations ODE, diff eq, Laplace transforms, initial value problems, dynamical systems" },
          { code: "STAT 211", title: "Principles of Statistics I", topics: "data analysis, probability, distributions, hypothesis testing, confidence intervals, regression" },
        ],
      },
      {
        term: "Fall 2024",
        courses: [
          { code: "CHEM 107", title: "General Chemistry for Engineering Students", topics: "chemical reactions, molecular structure, stoichiometry, thermodynamics" },
          { code: "CHEM 117", title: "General Chemistry for Engineering Students Laboratory", topics: "chemistry experiments, chemical reactions, lab techniques, measurement" },
          { code: "ENGR 102", title: "Engineering Laboratory I: Computation", topics: "coding, Python, computer programming, programming languages, computational thinking, algorithms, engineering modeling, problem solving" },
          { code: "FYEX 101", title: "Hullabaloo U", topics: "freshman seminar, college transition, student success, study skills" },
          { code: "MATH 251", title: "Engineering Mathematics III", topics: "calculus 3, multivariable calculus, vector calculus, partial derivatives, multiple integrals" },
          { code: "MATH 304", title: "Linear Algebra", topics: "matrices, vector spaces, eigenvalues, eigenvectors, linear transformations, systems of equations" },
          { code: "POLS 207", title: "State and Local Government", topics: "Texas politics, public policy, federalism, municipalities" },
          { code: "SOCI 217", title: "Introduction to Race and Ethnicity", topics: "racial inequality, identity, discrimination, social stratification" },
        ],
      },
    ],
  },
  {
    id: "precollege",
    title: "Precollege",
    groups: [
      {
        courses: [
          { code: "PHYS 201", title: "College Physics", topics: "classical mechanics, motion, force, energy, waves, thermodynamics" },
          { code: "ARTS 149", title: "Art History Survey I", topics: "painting, sculpture, architecture, visual culture" },
          { code: "CSCE 110", title: "Programming I", topics: "coding, software development, programming languages, algorithms, program design, debugging" },
          { code: "ECON 203", title: "Principles of Economics", topics: "macroeconomics, GDP, inflation, unemployment, monetary policy" },
          { code: "GEOG 201", title: "Introduction to Human Geography", topics: "population, migration, culture, cities, urban studies" },
          { code: "HIST 104", title: "World History Since 1500", topics: "modern global history, civilization, empires, colonialism" },
          { code: "PHYS 206", title: "Newtonian Mechanics for Engineering and Science", topics: "classical mechanics, motion, forces, energy, momentum, Newton laws" },
          { code: "PHYS 207", title: "Electricity and Magnetism for Engineering and Science", topics: "electromagnetism, electrical circuits, electric and magnetic fields" },
          { code: "PHYS 226", title: "Physics of Motion Laboratory", topics: "mechanics, forces, energy, experiments, measurement" },
          { code: "PHYS 227", title: "Electricity and Magnetism Laboratory", topics: "electromagnetism, electrical circuits, electric and magnetic fields, experiments" },
          { code: "POLS 206", title: "American National Government", topics: "United States US politics, constitution, democracy, federalism, public policy" },
          { code: "MATH 151", title: "Engineering Mathematics I", topics: "calculus 1, differential calculus, differentiation, derivatives, limits" },
          { code: "MATH 152", title: "Engineering Mathematics II", topics: "calculus 2, integral calculus, integration, sequences, series" },
          { code: "ENGL 222", title: "World Literature", topics: "literary analysis, poetry, fiction, drama, reading" },
          { code: "ENGL 221", title: "World Literature", topics: "literary analysis, poetry, fiction, drama, reading" },
          { code: "ENGL 104", title: "Composition and Rhetoric", topics: "writing, essays, argument, persuasion, research" },
          { code: "HIST 106", title: "History of the United States", topics: "American history, US history, Reconstruction, industrialization, modern America" },
          { code: "ENGL 103", title: "Introduction to Composition and Rhetoric", topics: "writing, essays, argument, persuasion" },
          { code: "HIST 105", title: "History of the United States", topics: "American history, US history, colonial America, American Revolution, Civil War" },
        ],
      },
    ],
  },
]
